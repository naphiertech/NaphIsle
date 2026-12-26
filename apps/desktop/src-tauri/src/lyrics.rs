use std::collections::HashMap;
use std::sync::Mutex;

use serde::Deserialize;
use serde_json::Value;

use crate::models::LyricLine;

#[derive(Debug, Clone)]
pub struct CachedLyrics {
    pub lines: Vec<LyricLine>,
    pub synced: bool,
    pub status: String,
    pub source: Option<String>,
    pub duration_diff_sec: Option<f64>,
}

impl Default for CachedLyrics {
    fn default() -> Self {
        Self::unavailable()
    }
}

impl CachedLyrics {
    pub fn ready(
        lines: Vec<LyricLine>,
        synced: bool,
        source: Option<String>,
        duration_diff_sec: Option<f64>,
    ) -> Self {
        Self {
            lines,
            synced,
            status: "ready".into(),
            source,
            duration_diff_sec,
        }
    }

    pub fn unavailable() -> Self {
        Self {
            lines: Vec::new(),
            synced: false,
            status: "unavailable".into(),
            source: None,
            duration_diff_sec: None,
        }
    }

    pub fn error() -> Self {
        Self {
            lines: Vec::new(),
            synced: false,
            status: "error".into(),
            source: None,
            duration_diff_sec: None,
        }
    }
}

pub struct LyricsCache {
    entries: Mutex<HashMap<String, CachedLyrics>>,
}

impl LyricsCache {
    pub fn new() -> Self {
        Self {
            entries: Mutex::new(HashMap::new()),
        }
    }

    pub fn get(&self, key: &str) -> Option<CachedLyrics> {
        self.entries.lock().ok()?.get(key).cloned()
    }

    pub fn insert(&self, key: String, value: CachedLyrics) {
        if let Ok(mut map) = self.entries.lock() {
            if map.len() > 128 {
                map.clear();
            }
            map.insert(key, value);
        }
    }

    pub fn remove(&self, key: &str) {
        if let Ok(mut map) = self.entries.lock() {
            map.remove(key);
        }
    }
}

pub fn make_track_key(artist: &str, title: &str) -> String {
    format!(
        "{}::{}",
        artist.trim().to_lowercase(),
        title.trim().to_lowercase()
    )
}

/// Parses standard LRC synced lyrics, honoring `[offset:+/-ms]` metadata tags
/// (positive offset shifts lines earlier; negative offset shifts lines later).
pub fn parse_lrc(lrc: &str) -> Vec<LyricLine> {
    let mut offset_ms: i64 = 0;
    let mut raw_entries: Vec<(u64, String)> = Vec::new();

    for raw_line in lrc.lines() {
        let line = raw_line.trim();
        if line.is_empty() {
            continue;
        }
        // Check for [offset:+/-123] metadata header
        if let Some(inner) = line.strip_prefix('[').and_then(|s| s.strip_suffix(']')) {
            if let Some((tag, val)) = inner.split_once(':') {
                if tag.trim().eq_ignore_ascii_case("offset") {
                    if let Ok(parsed) = val.trim().parse::<i64>() {
                        offset_ms = parsed.clamp(-30_000, 30_000);
                    }
                    continue;
                }
            }
        }

        let mut rest = line;
        let mut timestamps = Vec::new();
        while let Some(after_open) = rest.strip_prefix('[') {
            let Some((tag, remainder)) = after_open.split_once(']') else {
                break;
            };
            if let Some(ms) = parse_lrc_timestamp(tag) {
                timestamps.push(ms);
                rest = remainder;
            } else {
                break;
            }
        }
        let text = rest.trim();
        if timestamps.is_empty() || text.is_empty() {
            continue;
        }
        for time_ms in timestamps {
            raw_entries.push((time_ms, text.to_string()));
        }
    }

    let mut out: Vec<LyricLine> = raw_entries
        .into_iter()
        .map(|(ms, text)| {
            let shifted = (ms as i64 - offset_ms).max(0) as u64;
            LyricLine {
                time_ms: shifted,
                text,
            }
        })
        .collect();
    out.sort_by_key(|l| l.time_ms);
    out
}

fn parse_lrc_timestamp(tag: &str) -> Option<u64> {
    let (min_str, sec_part) = tag.split_once(':')?;
    let mins: u64 = min_str.trim().parse().ok()?;
    let (secs, frac_ms) = if let Some((s, f)) = sec_part.split_once('.') {
        let s_num: u64 = s.trim().parse().ok()?;
        let f_trim = f.trim();
        let ms = match f_trim.len() {
            1 => f_trim.parse::<u64>().ok()? * 100,
            2 => f_trim.parse::<u64>().ok()? * 10,
            _ => f_trim.get(..3)?.parse::<u64>().ok()?,
        };
        (s_num, ms)
    } else {
        (sec_part.trim().parse::<u64>().ok()?, 0)
    };
    Some(mins * 60_000 + secs * 1000 + frac_ms)
}

pub(crate) fn url_encode(input: &str) -> String {
    let mut out = String::with_capacity(input.len() * 2);
    for b in input.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char);
            }
            b' ' => out.push_str("%20"),
            _ => {
                use std::fmt::Write;
                let _ = write!(&mut out, "%{b:02X}");
            }
        }
    }
    out
}

fn parse_plain_lines(plain: &str) -> Vec<LyricLine> {
    plain
        .lines()
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .map(|text| LyricLine {
            time_ms: 0,
            text: text.to_string(),
        })
        .collect()
}

/// Normalizes noisy SMTC artist/title pairs across Spotify, YouTube Music, YouTube,
/// Apple Music, SoundCloud, Tidal, Deezer, and VLC.
pub fn normalize_artist_and_title(raw_artist: &str, raw_title: &str) -> (String, String) {
    let mut artist = clean_artist_name(raw_artist);
    let mut title = clean_track_title(raw_title);

    // Strip redundant "Artist - Title" prefix when SMTC title includes the artist
    if !artist.is_empty() {
        for sep in [" - ", " – ", " — "] {
            if let Some((left, right)) = title.split_once(sep) {
                if left.trim().eq_ignore_ascii_case(&artist) && !right.trim().is_empty() {
                    title = clean_track_title(right);
                    break;
                }
            }
        }
    } else {
        // When artist is missing (e.g. VLC or YouTube video), split "Artist - Title"
        for sep in [" - ", " – ", " — "] {
            if let Some((left, right)) = title.split_once(sep) {
                let l = clean_artist_name(left);
                let r = clean_track_title(right);
                if !l.is_empty() && !r.is_empty() {
                    artist = l;
                    title = r;
                    break;
                }
            }
        }
    }

    (artist, title)
}

/// Cleans YouTube Music / Spotify / Apple Music artist strings (e.g. "The Weeknd - Topic", "Artist1, Artist2").
pub fn clean_artist_name(raw: &str) -> String {
    let mut current = raw.trim().to_string();
    for suffix in [" - topic", " - vevo", " vevo", " official"] {
        if let Some(idx) = find_ascii_case_insensitive(&current, suffix) {
            current.truncate(idx);
        }
    }
    // Split multi-artist delimiters so primary artist matches cleanly across providers
    for delim in [", ", " • ", " · ", " feat. ", " ft. ", " & "] {
        if let Some(idx) = find_ascii_case_insensitive(&current, delim) {
            if idx > 0 {
                current.truncate(idx);
            }
        }
    }
    current.trim().to_string()
}

/// Unicode-safe suffix stripper (never indexes `raw` with byte offsets from `.to_lowercase()`).
pub fn clean_track_title(raw: &str) -> String {
    let mut current = raw.trim().to_string();
    let suffixes = [
        "(official music video)",
        "(official lyric video)",
        "(official visualizer)",
        "(official video)",
        "(official audio)",
        "(lyric video)",
        "(lyrics)",
        "(audio)",
        "(visualizer)",
        "(explicit)",
        "(clean)",
        "(remastered",
        "[official music video]",
        "[official lyric video]",
        "[official video]",
        "[official audio]",
        "[lyrics]",
        "[hd]",
        "[4k]",
        " (feat.",
        " (ft.",
        " (with ",
        " feat.",
        " ft.",
        " - youtube",
        " - topic",
        " | ",
    ];
    for suffix in suffixes {
        if let Some(byte_idx) = find_ascii_case_insensitive(&current, suffix) {
            current.truncate(byte_idx);
        }
    }
    current.trim().to_string()
}

fn find_ascii_case_insensitive(haystack: &str, ascii_needle: &str) -> Option<usize> {
    let h = haystack.as_bytes();
    let n = ascii_needle.as_bytes();
    if n.is_empty() || n.len() > h.len() {
        return None;
    }
    for i in 0..=(h.len() - n.len()) {
        if !haystack.is_char_boundary(i) {
            continue;
        }
        if h[i..i + n.len()].eq_ignore_ascii_case(n) {
            return Some(i);
        }
    }
    None
}

// ── Provider 1: LRCLIB ──────────────────────────────────────────────────────

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LrcLibItem {
    #[serde(default)]
    track_name: Option<String>,
    #[serde(default)]
    artist_name: Option<String>,
    #[serde(default)]
    duration: Option<f64>,
    synced_lyrics: Option<String>,
    plain_lyrics: Option<String>,
}

fn score_candidate(
    item: &LrcLibItem,
    clean_artist: &str,
    clean_title: &str,
    duration_sec: f64,
) -> i32 {
    let has_synced = item
        .synced_lyrics
        .as_deref()
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);
    let has_plain = item
        .plain_lyrics
        .as_deref()
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);
    if !has_synced && !has_plain {
        return -10_000;
    }

    let mut score = if has_synced { 1000 } else { 100 };

    // Strongly reward matching duration so studio master beats live/remix/radio edits
    if duration_sec > 10.0 {
        if let Some(cand_dur) = item.duration {
            let diff = (cand_dur - duration_sec).abs();
            if diff <= 2.0 {
                score += 400;
            } else if diff <= 5.0 {
                score += 240;
            } else if diff <= 10.0 {
                score += 100;
            } else if diff <= 20.0 {
                score -= 60;
            } else {
                score -= 260;
            }
        }
    }

    let want_title = clean_title.to_lowercase();
    if let Some(ref cand_title) = item.track_name {
        let ct = cand_title.trim().to_lowercase();
        if ct == want_title {
            score += 160;
        } else if ct.contains(&want_title) || want_title.contains(&ct) {
            score += 70;
        }
    }

    let want_artist = clean_artist.to_lowercase();
    if !want_artist.is_empty() {
        if let Some(ref cand_artist) = item.artist_name {
            let ca = cand_artist.trim().to_lowercase();
            if ca == want_artist {
                score += 140;
            } else if ca.contains(&want_artist) || want_artist.contains(&ca) {
                score += 60;
            }
        }
    }

    score
}

fn extract_lrclib_item(item: LrcLibItem, duration_sec: f64) -> Option<CachedLyrics> {
    let diff = if duration_sec > 10.0 {
        item.duration.map(|d| (d - duration_sec).abs())
    } else {
        None
    };

    if let Some(synced) = item.synced_lyrics {
        let lines = parse_lrc(&synced);
        if !lines.is_empty() {
            return Some(CachedLyrics::ready(lines, true, Some("LRCLIB".into()), diff));
        }
    }
    if let Some(plain) = item.plain_lyrics {
        let lines = parse_plain_lines(&plain);
        if !lines.is_empty() {
            return Some(CachedLyrics::ready(lines, false, Some("LRCLIB".into()), diff));
        }
    }
    None
}

fn pick_best_candidate(
    items: Vec<LrcLibItem>,
    clean_artist: &str,
    clean_title: &str,
    duration_sec: f64,
) -> Option<CachedLyrics> {
    let mut ranked: Vec<(i32, LrcLibItem)> = items
        .into_iter()
        .map(|item| (score_candidate(&item, clean_artist, clean_title, duration_sec), item))
        .filter(|(s, _)| *s > -10_000)
        .collect();
    ranked.sort_by_key(|a| std::cmp::Reverse(a.0));

    for (_, item) in ranked {
        if let Some(parsed) = extract_lrclib_item(item, duration_sec) {
            return Some(parsed);
        }
    }
    None
}

struct ProviderOutcome {
    lyrics: Option<CachedLyrics>,
    had_response: bool,
}

fn fetch_from_lrclib(
    clean_artist: &str,
    clean_title: &str,
    clean_album: &str,
    duration_sec: f64,
) -> ProviderOutcome {
    let mut had_response = false;
    let mut plain_fallback: Option<CachedLyrics> = None;

    // 1. Fast exact lookup with artist + track + optional album + duration
    if !clean_artist.is_empty() {
        let mut path = format!(
            "/api/get?artist_name={}&track_name={}",
            url_encode(clean_artist),
            url_encode(clean_title)
        );
        if !clean_album.is_empty() {
            path.push_str(&format!("&album_name={}", url_encode(clean_album)));
        }
        if duration_sec > 10.0 {
            path.push_str(&format!("&duration={}", duration_sec.round() as u64));
        }
        if let Some((status, body)) = winhttp_get_https("lrclib.net", &path) {
            had_response = true;
            if (200..300).contains(&status) {
                if let Ok(item) = serde_json::from_str::<LrcLibItem>(&body) {
                    if let Some(parsed) = extract_lrclib_item(item, duration_sec) {
                        if parsed.synced {
                            return ProviderOutcome {
                                lyrics: Some(parsed),
                                had_response: true,
                            };
                        }
                        plain_fallback = Some(parsed);
                    }
                }
            }
        }
    }

    // 2. Duration-scored search lookup
    let query = if clean_artist.is_empty() {
        clean_title.to_string()
    } else {
        format!("{clean_artist} {clean_title}")
    };
    let search_path = format!("/api/search?q={}", url_encode(&query));
    if let Some((status, body)) = winhttp_get_https("lrclib.net", &search_path) {
        had_response = true;
        if (200..300).contains(&status) {
            if let Ok(items) = serde_json::from_str::<Vec<LrcLibItem>>(&body) {
                if let Some(best) =
                    pick_best_candidate(items, clean_artist, clean_title, duration_sec)
                {
                    if best.synced || plain_fallback.is_none() {
                        return ProviderOutcome {
                            lyrics: Some(best),
                            had_response: true,
                        };
                    }
                }
            }
        }
    }

    ProviderOutcome {
        lyrics: plain_fallback,
        had_response,
    }
}

// ── Provider 2: YouTube Music InnerTube (LyricFind & Musixmatch) ────────────

fn extract_unique_ytm_video_ids(json_text: &str, max_ids: usize) -> Vec<String> {
    let mut ids = Vec::new();
    let needle = "\"videoId\":\"";
    let mut cursor = json_text;
    while let Some(pos) = cursor.find(needle) {
        let rest = &cursor[pos + needle.len()..];
        if let Some(end) = rest.find('"') {
            let candidate = &rest[..end];
            if candidate.len() == 11
                && candidate
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
                && !ids.iter().any(|existing: &String| existing == candidate)
            {
                ids.push(candidate.to_string());
                if ids.len() >= max_ids {
                    break;
                }
            }
            cursor = &rest[end..];
        } else {
            break;
        }
    }
    ids
}

fn extract_ytm_lyrics_browse_id(json_text: &str) -> Option<String> {
    let needle = "\"browseId\":\"MPLYt";
    let pos = json_text.find(needle)?;
    let start = pos + "\"browseId\":\"".len();
    let rest = &json_text[start..];
    let end = rest.find('"')?;
    Some(rest[..end].to_string())
}

fn clean_ytm_source_label(raw: Option<&str>) -> String {
    let Some(s) = raw else {
        return "YouTube Music".into();
    };
    let trimmed = s.trim();
    let stripped = trimmed
        .strip_prefix("Source:")
        .or_else(|| trimmed.strip_prefix("source:"))
        .unwrap_or(trimmed)
        .trim();
    if stripped.is_empty() {
        "YouTube Music".into()
    } else {
        stripped.to_string()
    }
}

fn find_json_field<'a>(value: &'a Value, key: &str) -> Option<&'a Value> {
    match value {
        Value::Object(map) => {
            if let Some(found) = map.get(key) {
                return Some(found);
            }
            for v in map.values() {
                if let Some(found) = find_json_field(v, key) {
                    return Some(found);
                }
            }
            None
        }
        Value::Array(arr) => {
            for v in arr {
                if let Some(found) = find_json_field(v, key) {
                    return Some(found);
                }
            }
            None
        }
        _ => None,
    }
}

pub fn parse_ytm_browse_lyrics(body: &str) -> Option<CachedLyrics> {
    let root: Value = serde_json::from_str(body).ok()?;

    let source_msg = find_json_field(&root, "sourceMessage").and_then(Value::as_str);
    let source_label = clean_ytm_source_label(source_msg);

    // 1. Millisecond-synced timedLyricsData (LyricFind / Musixmatch)
    if let Some(Value::Array(items)) = find_json_field(&root, "timedLyricsData") {
        let mut lines = Vec::with_capacity(items.len());
        for item in items {
            let text = item
                .get("lyricLine")
                .and_then(Value::as_str)
                .unwrap_or("")
                .trim();
            if text.is_empty() {
                continue;
            }
            let start_ms = item
                .get("cueRange")
                .and_then(|c| c.get("startTimeMilliseconds"))
                .and_then(|v| {
                    v.as_str()
                        .and_then(|s| s.parse::<u64>().ok())
                        .or_else(|| v.as_u64())
                });
            if let Some(time_ms) = start_ms {
                lines.push(LyricLine {
                    time_ms,
                    text: text.to_string(),
                });
            }
        }
        if !lines.is_empty() {
            lines.sort_by_key(|l| l.time_ms);
            return Some(CachedLyrics::ready(lines, true, Some(source_label), None));
        }
    }

    // 2. Fallback: plain unsynced lyrics from descriptionShelfRenderer
    if let Some(shelf) = find_json_field(&root, "musicDescriptionShelfRenderer")
        .or_else(|| find_json_field(&root, "descriptionShelfRenderer"))
    {
        let footer_src = shelf
            .get("footer")
            .and_then(|f| f.get("runs"))
            .and_then(Value::as_array)
            .and_then(|runs| runs.first())
            .and_then(|r| r.get("text"))
            .and_then(Value::as_str);
        let plain_source = clean_ytm_source_label(footer_src.or(source_msg));

        if let Some(runs) = shelf
            .get("description")
            .and_then(|d| d.get("runs"))
            .and_then(Value::as_array)
        {
            let mut combined = String::new();
            for run in runs {
                if let Some(t) = run.get("text").and_then(Value::as_str) {
                    combined.push_str(t);
                }
            }
            let lines = parse_plain_lines(&combined);
            if !lines.is_empty() {
                return Some(CachedLyrics::ready(lines, false, Some(plain_source), None));
            }
        }
    }

    None
}

fn ytm_search_video_ids(query: &str, songs_only: bool) -> (Vec<String>, bool) {
    let payload = if songs_only {
        serde_json::json!({
            "context": {
                "client": {
                    "clientName": "WEB_REMIX",
                    "clientVersion": "1.20250101.01.00",
                    "hl": "en",
                    "gl": "US"
                }
            },
            "query": query,
            "params": "EgWKAQIIAWoKEAMQBBAJEAoQBQ%3D%3D"
        })
    } else {
        serde_json::json!({
            "context": {
                "client": {
                    "clientName": "WEB_REMIX",
                    "clientVersion": "1.20250101.01.00",
                    "hl": "en",
                    "gl": "US"
                }
            },
            "query": query
        })
    };

    let Ok(body) = serde_json::to_string(&payload) else {
        return (Vec::new(), false);
    };
    let Some((status, resp)) = winhttp_post_json_https(
        "music.youtube.com",
        "/youtubei/v1/search?prettyPrint=false",
        &body,
    ) else {
        return (Vec::new(), false);
    };
    if !(200..300).contains(&status) {
        return (Vec::new(), true);
    }
    (extract_unique_ytm_video_ids(&resp, 3), true)
}

fn fetch_from_youtube_music(clean_artist: &str, clean_title: &str) -> ProviderOutcome {
    let query = if clean_artist.is_empty() {
        clean_title.to_string()
    } else {
        format!("{clean_artist} {clean_title}")
    };

    let (mut video_ids, mut had_response) = ytm_search_video_ids(&query, true);
    if video_ids.is_empty() {
        let (fallback_ids, fb_resp) = ytm_search_video_ids(&query, false);
        had_response |= fb_resp;
        video_ids = fallback_ids;
    }

    let mut plain_fallback: Option<CachedLyrics> = None;

    for vid in video_ids.into_iter().take(2) {
        let next_payload = serde_json::json!({
            "context": {
                "client": {
                    "clientName": "ANDROID_MUSIC",
                    "clientVersion": "7.27.52",
                    "androidSdkVersion": 34,
                    "hl": "en",
                    "gl": "US"
                }
            },
            "videoId": vid
        });
        let Ok(next_body) = serde_json::to_string(&next_payload) else {
            continue;
        };
        let Some((next_status, next_resp)) = winhttp_post_json_https(
            "music.youtube.com",
            "/youtubei/v1/next?prettyPrint=false",
            &next_body,
        ) else {
            continue;
        };
        had_response = true;
        if !(200..300).contains(&next_status) {
            continue;
        }
        let Some(browse_id) = extract_ytm_lyrics_browse_id(&next_resp) else {
            continue;
        };

        let browse_payload = serde_json::json!({
            "context": {
                "client": {
                    "clientName": "ANDROID_MUSIC",
                    "clientVersion": "7.27.52",
                    "androidSdkVersion": 34,
                    "hl": "en",
                    "gl": "US"
                }
            },
            "browseId": browse_id
        });
        let Ok(browse_body) = serde_json::to_string(&browse_payload) else {
            continue;
        };
        let Some((browse_status, browse_resp)) = winhttp_post_json_https(
            "music.youtube.com",
            "/youtubei/v1/browse?prettyPrint=false",
            &browse_body,
        ) else {
            continue;
        };
        had_response = true;
        if !(200..300).contains(&browse_status) {
            continue;
        }
        if let Some(parsed) = parse_ytm_browse_lyrics(&browse_resp) {
            if parsed.synced {
                return ProviderOutcome {
                    lyrics: Some(parsed),
                    had_response: true,
                };
            }
            if plain_fallback.is_none() {
                plain_fallback = Some(parsed);
            }
        }
    }

    ProviderOutcome {
        lyrics: plain_fallback,
        had_response,
    }
}

// ── Provider 3: lyrics.ovh (Plain Fallback) ─────────────────────────────────

#[derive(Debug, Deserialize)]
struct LyricsOvhResponse {
    lyrics: Option<String>,
}

fn fetch_from_lyrics_ovh(clean_artist: &str, clean_title: &str) -> ProviderOutcome {
    if clean_artist.is_empty() || clean_title.is_empty() {
        return ProviderOutcome {
            lyrics: None,
            had_response: false,
        };
    }
    let path = format!(
        "/v1/{}/{}",
        url_encode(clean_artist),
        url_encode(clean_title)
    );
    let Some((status, body)) = winhttp_get_https("api.lyrics.ovh", &path) else {
        return ProviderOutcome {
            lyrics: None,
            had_response: false,
        };
    };
    if (200..300).contains(&status) {
        if let Ok(resp) = serde_json::from_str::<LyricsOvhResponse>(&body) {
            if let Some(raw) = resp.lyrics {
                let lines = parse_plain_lines(&raw);
                if !lines.is_empty() {
                    return ProviderOutcome {
                        lyrics: Some(CachedLyrics::ready(
                            lines,
                            false,
                            Some("lyrics.ovh".into()),
                            None,
                        )),
                        had_response: true,
                    };
                }
            }
        }
    }
    ProviderOutcome {
        lyrics: None,
        had_response: true,
    }
}

// ── Multi-Source Selection ──────────────────────────────────────────────────

fn pick_best_provider_result(
    lrclib: Option<CachedLyrics>,
    ytm: Option<CachedLyrics>,
    source_key: &str,
) -> Option<CachedLyrics> {
    let is_youtube_source = matches!(source_key, "youtube-music" | "youtube");

    match (lrclib, ytm) {
        (Some(l), Some(y)) => {
            if l.synced && y.synced {
                if is_youtube_source {
                    // Exact same audio timeline as YouTube Music / YouTube
                    return Some(y);
                }
                // For Spotify, Apple Music, Tidal, Deezer, VLC, etc.:
                // prefer LRCLIB when duration closely matches studio master; otherwise YTM synced
                let tight_lrc = l.duration_diff_sec.map(|d| d <= 5.0).unwrap_or(true);
                if tight_lrc { Some(l) } else { Some(y) }
            } else if l.synced {
                Some(l)
            } else if y.synced || is_youtube_source {
                Some(y)
            } else {
                Some(l)
            }
        }
        (Some(l), None) => Some(l),
        (None, Some(y)) => Some(y),
        (None, None) => None,
    }
}

/// Parallel multi-source lyrics fetcher across LRCLIB + YouTube Music (LyricFind / Musixmatch)
/// with `lyrics.ovh` plain fallback. Works across Spotify, YouTube Music, Apple Music,
/// SoundCloud, Tidal, Deezer, VLC, and browser playback.
///
/// Returns `Ok(CachedLyrics)` on a definitive answer (`ready` or `unavailable`),
/// or `Err(())` when all providers failed/timed out (never permanently cached).
pub fn fetch_lyrics_for_track(
    artist: &str,
    title: &str,
    album: &str,
    duration_sec: f64,
    source_key: &str,
) -> Result<CachedLyrics, ()> {
    let (clean_artist, clean_title) = normalize_artist_and_title(artist, title);
    let clean_album = album.trim();
    if clean_title.is_empty() {
        return Ok(CachedLyrics::unavailable());
    }

    // Run LRCLIB and YouTube Music (ANDROID_MUSIC) concurrently
    let (lrc_out, ytm_out) = std::thread::scope(|s| {
        let lrc_handle = s.spawn(|| {
            fetch_from_lrclib(&clean_artist, &clean_title, clean_album, duration_sec)
        });
        let ytm_handle = s.spawn(|| fetch_from_youtube_music(&clean_artist, &clean_title));

        let lrc = lrc_handle.join().unwrap_or(ProviderOutcome {
            lyrics: None,
            had_response: false,
        });
        let ytm = ytm_handle.join().unwrap_or(ProviderOutcome {
            lyrics: None,
            had_response: false,
        });
        (lrc, ytm)
    });

    let mut had_response = lrc_out.had_response || ytm_out.had_response;

    if let Some(best) = pick_best_provider_result(lrc_out.lyrics, ytm_out.lyrics, source_key) {
        return Ok(best);
    }

    // Tertiary plain fallback: lyrics.ovh
    let ovh_out = fetch_from_lyrics_ovh(&clean_artist, &clean_title);
    had_response |= ovh_out.had_response;
    if let Some(plain) = ovh_out.lyrics {
        return Ok(plain);
    }

    if had_response {
        Ok(CachedLyrics::unavailable())
    } else {
        Err(())
    }
}

// ── WinHTTP HTTPS Client (GET + POST JSON, 2 MB cap, 8s receive timeout) ────

pub(crate) const APP_USER_AGENT: &str =
    concat!("NaphIsle/", env!("CARGO_PKG_VERSION"), " (https://naphisle.dev)");

pub(crate) fn winhttp_get_https(host: &str, path: &str) -> Option<(u32, String)> {
    winhttp_request_https("GET", host, path, None, None)
}

fn winhttp_post_json_https(host: &str, path: &str, json_body: &str) -> Option<(u32, String)> {
    winhttp_request_https(
        "POST",
        host,
        path,
        Some("Content-Type: application/json\r\n"),
        Some(json_body.as_bytes()),
    )
}

#[cfg(windows)]
fn winhttp_request_https(
    method: &str,
    host: &str,
    path: &str,
    extra_headers: Option<&str>,
    body_bytes: Option<&[u8]>,
) -> Option<(u32, String)> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::Networking::WinHttp::{
        WinHttpCloseHandle, WinHttpConnect, WinHttpOpen, WinHttpOpenRequest,
        WinHttpQueryDataAvailable, WinHttpQueryHeaders, WinHttpReadData, WinHttpReceiveResponse,
        WinHttpSendRequest, WinHttpSetTimeouts, WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
        WINHTTP_FLAG_SECURE, WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_QUERY_STATUS_CODE,
    };

    const MAX_BODY_BYTES: usize = 2_097_152; // 2 MB so large YTM / LRCLIB payloads never truncate

    fn wide(s: &str) -> Vec<u16> {
        OsStr::new(s)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    }

    unsafe {
        let ua = wide(APP_USER_AGENT);
        let session = WinHttpOpen(
            PCWSTR(ua.as_ptr()),
            WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
            PCWSTR::null(),
            PCWSTR::null(),
            0,
        );
        if session.is_null() {
            return None;
        }
        let _ = WinHttpSetTimeouts(session, 5000, 5000, 5000, 8000);

        let host_w = wide(host);
        let connect = WinHttpConnect(session, PCWSTR(host_w.as_ptr()), 443, 0);
        if connect.is_null() {
            let _ = WinHttpCloseHandle(session);
            return None;
        }

        let verb = wide(method);
        let path_w = wide(path);
        let req = WinHttpOpenRequest(
            connect,
            PCWSTR(verb.as_ptr()),
            PCWSTR(path_w.as_ptr()),
            PCWSTR::null(),
            PCWSTR::null(),
            std::ptr::null(),
            WINHTTP_FLAG_SECURE,
        );
        if req.is_null() {
            let _ = WinHttpCloseHandle(connect);
            let _ = WinHttpCloseHandle(session);
            return None;
        }

        let headers_w: Option<Vec<u16>> = extra_headers.map(|h| {
            OsStr::new(h).encode_wide().collect()
        });
        let headers_slice = headers_w.as_deref();
        let (opt_ptr, opt_len) = match body_bytes {
            Some(b) if !b.is_empty() => (Some(b.as_ptr() as *const std::ffi::c_void), b.len() as u32),
            _ => (None, 0),
        };

        let mut result: Option<(u32, String)> = None;
        let ok = WinHttpSendRequest(req, headers_slice, opt_ptr, opt_len, opt_len, 0).is_ok()
            && WinHttpReceiveResponse(req, std::ptr::null_mut()).is_ok();

        if ok {
            let mut status_code: u32 = 0;
            let mut status_len = std::mem::size_of::<u32>() as u32;
            let status_ok = WinHttpQueryHeaders(
                req,
                WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                PCWSTR::null(),
                Some(&mut status_code as *mut u32 as *mut _),
                &mut status_len,
                std::ptr::null_mut(),
            )
            .is_ok();

            if status_ok {
                let mut body = Vec::new();
                if (200..300).contains(&status_code) {
                    loop {
                        let mut avail: u32 = 0;
                        if WinHttpQueryDataAvailable(req, &mut avail).is_err() || avail == 0 {
                            break;
                        }
                        let chunk_len = avail.min(32_768) as usize;
                        let mut buf = vec![0u8; chunk_len];
                        let mut read: u32 = 0;
                        if WinHttpReadData(
                            req,
                            buf.as_mut_ptr() as *mut _,
                            chunk_len as u32,
                            &mut read,
                        )
                        .is_err()
                            || read == 0
                        {
                            break;
                        }
                        body.extend_from_slice(&buf[..read as usize]);
                        if body.len() >= MAX_BODY_BYTES {
                            break;
                        }
                    }
                }
                result = Some((status_code, String::from_utf8_lossy(&body).into_owned()));
            }
        }

        let _ = WinHttpCloseHandle(req);
        let _ = WinHttpCloseHandle(connect);
        let _ = WinHttpCloseHandle(session);

        result
    }
}

#[cfg(not(windows))]
fn winhttp_request_https(
    _method: &str,
    _host: &str,
    _path: &str,
    _extra_headers: Option<&str>,
    _body_bytes: Option<&[u8]>,
) -> Option<(u32, String)> {
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_lrc_parses_synced_timestamps_and_honors_offset_tag() {
        let sample = "[offset:-500]\n[00:12.50]Neon lights across the bay\n[00:05.20]Midnight rain on glass\n[ar:Artist]\n";
        let lines = parse_lrc(sample);
        assert_eq!(lines.len(), 2);
        // -500ms offset shifts timestamps 500ms later
        assert_eq!(lines[0].time_ms, 5700);
        assert_eq!(lines[0].text, "Midnight rain on glass");
        assert_eq!(lines[1].time_ms, 13000);
    }

    #[test]
    fn normalize_artist_and_title_handles_youtube_spotify_and_vlc_formats() {
        assert_eq!(
            normalize_artist_and_title("The Weeknd - Topic", "İstanbul Nights (Official Lyric Video)"),
            ("The Weeknd".into(), "İstanbul Nights".into())
        );
        assert_eq!(
            normalize_artist_and_title("Olivia Rodrigo", "Olivia Rodrigo - the cure (Official Video)"),
            ("Olivia Rodrigo".into(), "the cure".into())
        );
        assert_eq!(
            normalize_artist_and_title("", "Daft Punk - Instant Crush (feat. Julian Casablancas)"),
            ("Daft Punk".into(), "Instant Crush".into())
        );
    }

    #[test]
    fn candidate_scoring_prefers_matching_duration_over_first_wrong_version() {
        let wrong_live = LrcLibItem {
            track_name: Some("Hong Kong (Live)".into()),
            artist_name: Some("The Weeknd".into()),
            duration: Some(315.0),
            synced_lyrics: Some("[00:25.00]Live crowd intro".into()),
            plain_lyrics: None,
        };
        let exact_studio = LrcLibItem {
            track_name: Some("Hong Kong".into()),
            artist_name: Some("The Weeknd".into()),
            duration: Some(217.0),
            synced_lyrics: Some("[00:08.00]Studio first line".into()),
            plain_lyrics: None,
        };
        let best =
            pick_best_candidate(vec![wrong_live, exact_studio], "The Weeknd", "Hong Kong", 217.0)
                .expect("best match");
        assert!(best.synced);
        assert_eq!(best.lines[0].text, "Studio first line");
    }

    #[test]
    fn plain_lyrics_do_not_fabricate_fake_timestamps() {
        let plain = LrcLibItem {
            track_name: Some("Song".into()),
            artist_name: Some("Artist".into()),
            duration: Some(180.0),
            synced_lyrics: None,
            plain_lyrics: Some("Line one\nLine two".into()),
        };
        let parsed = extract_lrclib_item(plain, 180.0).expect("plain");
        assert!(!parsed.synced);
        assert_eq!(parsed.lines.len(), 2);
        assert_eq!(parsed.lines[0].time_ms, 0);
        assert_eq!(parsed.lines[1].time_ms, 0);
    }

    #[test]
    fn parse_ytm_browse_lyrics_extracts_timed_lyricfind_and_plain_fallback() {
        let timed_json = r#"{
            "contents": {
                "timedLyricsModel": {
                    "timedLyricsData": [
                        {"lyricLine": "All the pretty girls", "cueRange": {"startTimeMilliseconds": "13360", "endTimeMilliseconds": "14700"}},
                        {"lyricLine": "In the foreground of my mind", "cueRange": {"startTimeMilliseconds": "14700", "endTimeMilliseconds": "19920"}}
                    ],
                    "sourceMessage": "Source: LyricFind"
                }
            }
        }"#;
        let parsed = parse_ytm_browse_lyrics(timed_json).expect("timed ytm");
        assert!(parsed.synced);
        assert_eq!(parsed.source.as_deref(), Some("LyricFind"));
        assert_eq!(parsed.lines.len(), 2);
        assert_eq!(parsed.lines[0].time_ms, 13_360);
        assert_eq!(parsed.lines[0].text, "All the pretty girls");

        let plain_json = r#"{
            "contents": {
                "musicDescriptionShelfRenderer": {
                    "description": {"runs": [{"text": "Verse one\nVerse two"}]},
                    "footer": {"runs": [{"text": "Source: Musixmatch"}]}
                }
            }
        }"#;
        let parsed_plain = parse_ytm_browse_lyrics(plain_json).expect("plain ytm");
        assert!(!parsed_plain.synced);
        assert_eq!(parsed_plain.source.as_deref(), Some("Musixmatch"));
        assert_eq!(parsed_plain.lines.len(), 2);
        assert_eq!(parsed_plain.lines[0].time_ms, 0);
    }

    #[test]
    fn provider_selection_prefers_synced_and_matches_source_player() {
        let lrc_plain = CachedLyrics::ready(
            vec![LyricLine { time_ms: 0, text: "plain".into() }],
            false,
            Some("LRCLIB".into()),
            Some(1.0),
        );
        let ytm_synced = CachedLyrics::ready(
            vec![LyricLine { time_ms: 1000, text: "synced".into() }],
            true,
            Some("LyricFind".into()),
            None,
        );
        let chosen = pick_best_provider_result(Some(lrc_plain), Some(ytm_synced.clone()), "spotify")
            .expect("chosen");
        assert!(chosen.synced);
        assert_eq!(chosen.source.as_deref(), Some("LyricFind"));

        let lrc_synced_tight = CachedLyrics::ready(
            vec![LyricLine { time_ms: 1000, text: "lrc".into() }],
            true,
            Some("LRCLIB".into()),
            Some(1.2),
        );
        // Spotify with tight LRCLIB duration prefers LRCLIB
        let spotify_pick =
            pick_best_provider_result(Some(lrc_synced_tight.clone()), Some(ytm_synced.clone()), "spotify")
                .expect("spotify pick");
        assert_eq!(spotify_pick.source.as_deref(), Some("LRCLIB"));

        // YouTube Music prefers YouTube Music timed lyrics (exact audio timeline)
        let ytm_pick =
            pick_best_provider_result(Some(lrc_synced_tight), Some(ytm_synced), "youtube-music")
                .expect("ytm pick");
        assert_eq!(ytm_pick.source.as_deref(), Some("LyricFind"));
    }
}
