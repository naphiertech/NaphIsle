use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use crate::audio::read_media_app_volume_by_source;
use crate::error::{AppResult, NaphIsleError};
use crate::icons::resolve_app_icon_data_url;
use crate::models::{MediaSessionSummary, MediaState};

const WINDOWS_TO_UNIX_EPOCH_TICKS: i64 = 116_444_736_000_000_000;

#[cfg(windows)]
struct SmtcComGuard(bool);

#[cfg(windows)]
impl SmtcComGuard {
    fn init() -> Self {
        use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
        let hr = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
        Self(hr.is_ok())
    }
}

#[cfg(windows)]
impl Drop for SmtcComGuard {
    fn drop(&mut self) {
        if self.0 {
            unsafe { windows::Win32::System::Com::CoUninitialize() };
        }
    }
}

#[derive(Debug, Clone, Default)]
pub struct MediaTarget {
    pub source_app: String,
    pub source_key: String,
    pub source_label: String,
    pub track_title: String,
}

struct MediaTrackerCache {
    artwork_by_track: HashMap<String, String>,
    preferred_source_app: Option<String>,
    last_track_key: String,
    last_raw_pos_ticks: i64,
    last_updated_ticks: i64,
    last_is_playing: bool,
    last_observed_instant: Instant,
    last_extrapolated_sec: f64,
    last_target: MediaTarget,
}

impl MediaTrackerCache {
    fn new() -> Self {
        Self {
            artwork_by_track: HashMap::new(),
            preferred_source_app: None,
            last_track_key: String::new(),
            last_raw_pos_ticks: -1,
            last_updated_ticks: 0,
            last_is_playing: false,
            last_observed_instant: Instant::now(),
            last_extrapolated_sec: 0.0,
            last_target: MediaTarget::default(),
        }
    }
}

pub fn select_media_session(source_app: &str) {
    let trimmed = source_app.trim();
    if let Ok(mut c) = cache().lock() {
        c.preferred_source_app = if trimmed.is_empty() {
            None
        } else {
            Some(trimmed.to_string())
        };
        c.last_raw_pos_ticks = -1;
    }
}

pub fn make_unique_session_id(source_app: &str, occurrence: usize) -> String {
    if occurrence == 0 {
        source_app.to_string()
    } else {
        format!("{source_app}#{occurrence}")
    }
}

pub fn pick_active_session_index(
    sessions: &[(String, bool)],
    preferred: Option<&str>,
    windows_current: Option<&str>,
) -> Option<usize> {
    if sessions.is_empty() {
        return None;
    }
    if let Some(pref) = preferred {
        if let Some(idx) = sessions.iter().position(|(id, _)| id == pref) {
            return Some(idx);
        }
    }
    if let Some(cur) = windows_current {
        if let Some(idx) = sessions.iter().position(|(id, _)| id == cur) {
            return Some(idx);
        }
    }
    sessions
        .iter()
        .position(|(_, playing)| *playing)
        .or(Some(0))
}

pub fn sort_session_summaries(summaries: &mut [MediaSessionSummary]) {
    summaries.sort_by(|a, b| {
        b.is_playing
            .cmp(&a.is_playing)
            .then_with(|| a.source_label.to_lowercase().cmp(&b.source_label.to_lowercase()))
            .then_with(|| a.id.cmp(&b.id))
    });
}

pub fn last_known_track_key() -> String {
    cache()
        .lock()
        .map(|c| c.last_track_key.clone())
        .unwrap_or_default()
}

fn cache() -> &'static Mutex<MediaTrackerCache> {
    static CACHE: OnceLock<Mutex<MediaTrackerCache>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(MediaTrackerCache::new()))
}

pub fn last_known_media_source_app() -> String {
    cache()
        .lock()
        .map(|c| c.last_target.source_app.clone())
        .unwrap_or_default()
}

pub fn last_known_media_target() -> MediaTarget {
    cache()
        .lock()
        .map(|c| c.last_target.clone())
        .unwrap_or_default()
}

pub fn current_windows_filetime_ticks() -> i64 {
    let unix_100ns = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| (d.as_nanos() / 100) as i64)
        .unwrap_or(0);
    unix_100ns.saturating_add(WINDOWS_TO_UNIX_EPOCH_TICKS)
}

#[cfg(windows)]
fn detect_image_mime(bytes: &[u8]) -> &'static str {
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        "image/jpeg"
    } else if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP") {
        "image/webp"
    } else if bytes.starts_with(b"GIF8") {
        "image/gif"
    } else {
        "image/png"
    }
}

fn browser_hint_from_source(source_app: &str) -> Option<(&'static str, &'static str, &'static str)> {
    let lower = source_app.to_lowercase();
    if lower.contains("brave") {
        Some(("brave", "Brave", "brave"))
    } else if lower.contains("chrome") {
        Some(("chrome", "Google Chrome", "chrome"))
    } else if lower.contains("msedge") || lower.contains("edge") {
        Some(("edge", "Microsoft Edge", "msedge"))
    } else if lower.contains("firefox") {
        Some(("firefox", "Firefox", "firefox"))
    } else if lower.contains("opera") {
        Some(("opera", "Opera", "opera"))
    } else if lower.contains("vivaldi") {
        Some(("vivaldi", "Vivaldi", "vivaldi"))
    } else if lower.contains("arc") {
        Some(("arc", "Arc", "arc"))
    } else if lower.contains("zen") {
        Some(("zen", "Zen Browser", "zen"))
    } else {
        None
    }
}

fn match_streaming_service_in_text(text: &str) -> Option<(&'static str, &'static str)> {
    let lower = text.to_lowercase();
    if lower.contains("youtube music") || lower.contains("music.youtube") || lower.contains("ytmusic") {
        Some(("youtube-music", "YouTube Music"))
    } else if lower.contains("spotify") {
        Some(("spotify", "Spotify"))
    } else if lower.contains("apple music") || lower.contains("applemusic") || lower.contains("itunes") {
        Some(("apple-music", "Apple Music"))
    } else if lower.contains("soundcloud") {
        Some(("soundcloud", "SoundCloud"))
    } else if lower.contains("tidal") {
        Some(("tidal", "Tidal"))
    } else if lower.contains("deezer") {
        Some(("deezer", "Deezer"))
    } else if lower.contains("twitch") {
        Some(("twitch", "Twitch"))
    } else if lower.contains("netflix") {
        Some(("netflix", "Netflix"))
    } else if lower.contains("youtube") {
        Some(("youtube", "YouTube"))
    } else {
        None
    }
}

pub fn classify_media_source(
    source_app: &str,
    browser_titles: &[String],
    track_title: &str,
) -> (String, String) {
    let lower = source_app.to_lowercase();

    // 1. Direct native app matches
    if lower.contains("spotify") {
        return ("spotify".into(), "Spotify".into());
    }
    if lower.contains("applemusic") || lower.contains("apple.music") || lower.contains("itunes") {
        return ("apple-music".into(), "Apple Music".into());
    }
    if lower.contains("ytmusic") || lower.contains("pear-desktop") || lower.contains("th-ch") {
        return ("youtube-music".into(), "YouTube Music".into());
    }
    if lower.contains("tidal") {
        return ("tidal".into(), "Tidal".into());
    }
    if lower.contains("deezer") {
        return ("deezer".into(), "Deezer".into());
    }
    if lower.contains("soundcloud") {
        return ("soundcloud".into(), "SoundCloud".into());
    }
    if lower.contains("vlc") {
        return ("vlc".into(), "VLC".into());
    }
    if lower.contains("foobar") {
        return ("foobar".into(), "foobar2000".into());
    }
    if lower.contains("musicbee") {
        return ("musicbee".into(), "MusicBee".into());
    }

    // 2. Browser media: inspect open window titles (prioritizing windows matching track_title)
    if let Some((b_key, b_label, _)) = browser_hint_from_source(source_app) {
        let track_needle = track_title.trim().to_lowercase();
        if !track_needle.is_empty() {
            for win_title in browser_titles {
                if win_title.to_lowercase().contains(&track_needle) {
                    if let Some((k, l)) = match_streaming_service_in_text(win_title) {
                        return (k.into(), l.into());
                    }
                }
            }
        }
        for win_title in browser_titles {
            if let Some((k, l)) = match_streaming_service_in_text(win_title) {
                return (k.into(), l.into());
            }
        }
        return (b_key.into(), b_label.into());
    }

    // 3. Fallback: clean display name from executable or AUMID
    let cleaned = source_app
        .rsplit(['\\', '/'])
        .next()
        .unwrap_or(source_app)
        .split('!')
        .next()
        .unwrap_or(source_app);
    let stem = cleaned
        .strip_suffix(".exe")
        .or_else(|| cleaned.strip_suffix(".EXE"))
        .unwrap_or(cleaned)
        .trim();
    if stem.is_empty() {
        return ("media".into(), "Media".into());
    }
    let key: String = stem
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect();
    (key, stem.to_string())
}

#[cfg(windows)]
pub(crate) fn collect_browser_window_titles(proc_needle: &str) -> Vec<String> {
    use windows::core::PWSTR;
    use windows::Win32::Foundation::{CloseHandle, BOOL, HWND, LPARAM};
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowTextLengthW, GetWindowTextW, GetWindowThreadProcessId,
        IsWindowVisible,
    };

    struct Ctx {
        needle: String,
        titles: Vec<String>,
    }

    unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let ctx = &mut *(lparam.0 as *mut Ctx);
        if !IsWindowVisible(hwnd).as_bool() {
            return BOOL(1);
        }
        let text_len = GetWindowTextLengthW(hwnd);
        if text_len <= 0 {
            return BOOL(1);
        }
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 {
            return BOOL(1);
        }
        let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
            return BOOL(1);
        };
        let mut pbuf = [0u16; 260];
        let mut plen = pbuf.len() as u32;
        let matches = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            PWSTR(pbuf.as_mut_ptr()),
            &mut plen,
        )
        .is_ok()
            && String::from_utf16_lossy(&pbuf[..plen as usize])
                .to_lowercase()
                .contains(&ctx.needle);
        let _ = CloseHandle(handle);

        if matches {
            let mut tbuf = vec![0u16; (text_len as usize) + 1];
            let read = GetWindowTextW(hwnd, &mut tbuf) as usize;
            if read > 0 {
                ctx.titles.push(String::from_utf16_lossy(&tbuf[..read]));
            }
        }
        BOOL(1)
    }

    let mut ctx = Ctx {
        needle: proc_needle.to_lowercase(),
        titles: Vec::new(),
    };
    unsafe {
        let _ = EnumWindows(Some(cb), LPARAM(&mut ctx as *mut _ as isize));
    }
    ctx.titles
}

pub fn extrapolate_smtc_position_sec(
    raw_pos_ticks: i64,
    last_updated_ticks: i64,
    now_ticks: i64,
    playback_rate: f64,
    duration_sec: f64,
    is_playing: bool,
) -> Option<f64> {
    let base_sec = (raw_pos_ticks.max(0) as f64) / 10_000_000.0;
    if !is_playing {
        return Some(if duration_sec > 0.0 {
            base_sec.min(duration_sec)
        } else {
            base_sec
        });
    }
    if last_updated_ticks <= WINDOWS_TO_UNIX_EPOCH_TICKS {
        return None;
    }
    let delta_ticks = now_ticks.saturating_sub(last_updated_ticks).max(0);
    let delta_sec = (delta_ticks as f64) / 10_000_000.0;
    if delta_sec > 86_400.0 {
        return None;
    }
    let rate = if playback_rate > 0.05 && playback_rate <= 4.0 {
        playback_rate
    } else {
        1.0
    };
    let pos = base_sec + delta_sec * rate;
    Some(if duration_sec > 0.0 {
        pos.min(duration_sec)
    } else {
        pos
    })
}

#[cfg(windows)]
fn resolve_target_smtc_session(
    manager: &windows::Media::Control::GlobalSystemMediaTransportControlsSessionManager,
) -> Option<(
    String,
    windows::Media::Control::GlobalSystemMediaTransportControlsSession,
)> {
    use windows::Media::Control::GlobalSystemMediaTransportControlsSessionPlaybackStatus;

    let preferred = cache()
        .lock()
        .ok()
        .and_then(|c| c.preferred_source_app.clone());

    let win_current = manager.GetCurrentSession().ok();
    let win_current_id = win_current
        .as_ref()
        .and_then(|s| s.SourceAppUserModelId().ok())
        .map(|s| s.to_string_lossy());

    if let Ok(list) = manager.GetSessions() {
        let count = list.Size().unwrap_or(0);
        let mut raw_sessions = Vec::with_capacity(count as usize);
        let mut meta = Vec::with_capacity(count as usize);
        let mut seen_counts: HashMap<String, usize> = HashMap::new();
        for i in 0..count {
            if let Ok(sess) = list.GetAt(i) {
                let raw_id = sess
                    .SourceAppUserModelId()
                    .map(|s| s.to_string_lossy())
                    .unwrap_or_default();
                if raw_id.is_empty() {
                    continue;
                }
                let occ = seen_counts.entry(raw_id.clone()).or_insert(0);
                let unique_id = make_unique_session_id(&raw_id, *occ);
                *occ += 1;
                let is_playing = sess
                    .GetPlaybackInfo()
                    .ok()
                    .and_then(|p| p.PlaybackStatus().ok())
                    .map(|st| st == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
                    .unwrap_or(false);
                raw_sessions.push((unique_id.clone(), sess));
                meta.push((unique_id, is_playing));
            }
        }
        if let Some(pref) = preferred.as_deref() {
            if !meta.iter().any(|(id, _)| id == pref) {
                // Selected player exited: clear sticky selection so fallback resumes naturally
                if let Ok(mut c) = cache().lock() {
                    c.preferred_source_app = None;
                }
            }
        }
        if let Some(idx) =
            pick_active_session_index(&meta, preferred.as_deref(), win_current_id.as_deref())
        {
            return raw_sessions.into_iter().nth(idx);
        }
    }

    win_current.map(|s| {
        let id = s
            .SourceAppUserModelId()
            .map(|x| x.to_string_lossy())
            .unwrap_or_default();
        (id, s)
    })
}

#[cfg(windows)]
pub fn read_smtc_media_state() -> MediaState {
    use base64::Engine;
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSessionManager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus,
    };
    use windows::Storage::Streams::{Buffer, InputStreamOptions};

    let _com = SmtcComGuard::init();

    let Ok(op) = GlobalSystemMediaTransportControlsSessionManager::RequestAsync() else {
        return MediaState::default();
    };
    let Ok(manager) = op.get() else {
        return MediaState::default();
    };

    // Collect lightweight summaries of all active/paused sessions for cross-source switching
    let mut browser_titles_cache: HashMap<&'static str, Vec<String>> = HashMap::new();
    let mut seen_counts: HashMap<String, usize> = HashMap::new();
    let mut sessions_list: Vec<MediaSessionSummary> = Vec::new();
    if let Ok(all) = manager.GetSessions() {
        let count = all.Size().unwrap_or(0);
        for i in 0..count {
            let Ok(sess) = all.GetAt(i) else {
                continue;
            };
            let raw_id = sess
                .SourceAppUserModelId()
                .map(|s| s.to_string_lossy())
                .unwrap_or_default();
            if raw_id.is_empty() {
                continue;
            }
            let occ = seen_counts.entry(raw_id.clone()).or_insert(0);
            let unique_id = make_unique_session_id(&raw_id, *occ);
            *occ += 1;
            let playing = sess
                .GetPlaybackInfo()
                .ok()
                .and_then(|p| p.PlaybackStatus().ok())
                .map(|st| st == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
                .unwrap_or(false);
            let (s_title, s_artist) = sess
                .TryGetMediaPropertiesAsync()
                .ok()
                .and_then(|p| p.get().ok())
                .map(|props| {
                    (
                        props.Title().map(|s| s.to_string_lossy()).unwrap_or_default(),
                        props.Artist().map(|s| s.to_string_lossy()).unwrap_or_default(),
                    )
                })
                .unwrap_or_default();
            if s_title.is_empty() && !playing {
                continue;
            }
            let titles: &[String] = match browser_hint_from_source(&raw_id) {
                Some((_, _, proc_needle)) => browser_titles_cache
                    .entry(proc_needle)
                    .or_insert_with(|| collect_browser_window_titles(proc_needle))
                    .as_slice(),
                None => &[],
            };
            let (s_key, s_label) = classify_media_source(&raw_id, titles, &s_title);
            let s_icon = resolve_app_icon_data_url(&s_label)
                .or_else(|| resolve_app_icon_data_url(&raw_id));
            sessions_list.push(MediaSessionSummary {
                id: unique_id,
                source_key: s_key,
                source_label: s_label,
                source_icon_url: s_icon,
                title: s_title,
                artist: s_artist,
                is_playing: playing,
            });
        }
    }
    sort_session_summaries(&mut sessions_list);

    let Some((active_session_id, session)) = resolve_target_smtc_session(&manager) else {
        return MediaState::default();
    };

    let source_app = session
        .SourceAppUserModelId()
        .map(|s| s.to_string_lossy())
        .unwrap_or_default();

    let mut title = String::new();
    let mut artist = String::new();
    let mut album = String::new();
    let mut artwork_url = None;

    if let Ok(props_op) = session.TryGetMediaPropertiesAsync() {
        if let Ok(props) = props_op.get() {
            title = props.Title().map(|s| s.to_string_lossy()).unwrap_or_default();
            artist = props.Artist().map(|s| s.to_string_lossy()).unwrap_or_default();
            album = props
                .AlbumTitle()
                .map(|s| s.to_string_lossy())
                .unwrap_or_default();

            let track_key = format!("{title}::{artist}::{album}");
            let cached_art = cache()
                .lock()
                .ok()
                .and_then(|c| c.artwork_by_track.get(&track_key).cloned());

            if let Some(found) = cached_art {
                artwork_url = Some(found);
            } else if let Ok(thumb_ref) = props.Thumbnail() {
                if let Ok(stream_op) = thumb_ref.OpenReadAsync() {
                    if let Ok(stream) = stream_op.get() {
                        if let Ok(size) = stream.Size() {
                            let capped = size.min(512_000) as u32;
                            if capped > 0 {
                                if let Ok(buf) = Buffer::Create(capped) {
                                    if let Ok(read_op) =
                                        stream.ReadAsync(&buf, capped, InputStreamOptions::None)
                                    {
                                        if let Ok(filled) = read_op.get() {
                                            if let Ok(len) = filled.Length() {
                                                if len > 0 {
                                                    if let Ok(reader) =
                                                        windows::Storage::Streams::DataReader::FromBuffer(
                                                            &filled,
                                                        )
                                                    {
                                                        let mut bytes = vec![0u8; len as usize];
                                                        if reader.ReadBytes(&mut bytes).is_ok() {
                                                            let mime = detect_image_mime(&bytes);
                                                            let b64 = base64::engine::general_purpose::STANDARD
                                                                .encode(bytes);
                                                            let data_uri = format!(
                                                                "data:{mime};base64,{b64}"
                                                            );
                                                            artwork_url = Some(data_uri.clone());
                                                            // Only cache present artwork (never permanently cache None)
                                                            if let Ok(mut c) = cache().lock() {
                                                                if c.artwork_by_track.len() > 32 {
                                                                    c.artwork_by_track.clear();
                                                                }
                                                                c.artwork_by_track
                                                                    .insert(track_key, data_uri);
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    let mut is_playing = false;
    let mut shuffle = false;
    let mut repeat = "off".to_string();
    let mut playback_rate = 1.0f64;
    let mut can_shuffle = false;
    let mut can_repeat = false;
    let mut can_next = true;
    let mut can_prev = true;
    let mut can_seek = true;

    if let Ok(playback) = session.GetPlaybackInfo() {
        if let Ok(status) = playback.PlaybackStatus() {
            is_playing = status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing;
        }
        if let Ok(shuf) = playback.IsShuffleActive() {
            shuffle = shuf.Value().unwrap_or(false);
        }
        if let Ok(rate) = playback.PlaybackRate() {
            playback_rate = rate.Value().unwrap_or(1.0);
        }
        if let Ok(rep) = playback.AutoRepeatMode() {
            if let Ok(mode) = rep.Value() {
                repeat = match mode.0 {
                    1 => "one".into(),
                    2 => "all".into(),
                    _ => "off".into(),
                };
            }
        }
        if let Ok(controls) = playback.Controls() {
            can_shuffle = controls.IsShuffleEnabled().unwrap_or(false);
            can_repeat = controls.IsRepeatEnabled().unwrap_or(false);
            can_next = controls.IsNextEnabled().unwrap_or(false);
            can_prev = controls.IsPreviousEnabled().unwrap_or(false);
            can_seek = controls.IsPlaybackPositionEnabled().unwrap_or(false);
        }
    }

    let mut raw_pos_ticks = 0i64;
    let mut end_ticks = 0i64;
    let mut last_updated_ticks = 0i64;
    if let Ok(tl) = session.GetTimelineProperties() {
        if let Ok(pos) = tl.Position() {
            raw_pos_ticks = pos.Duration.max(0);
        }
        if let Ok(end) = tl.EndTime() {
            end_ticks = end.Duration.max(0);
        }
        if let Ok(updated) = tl.LastUpdatedTime() {
            last_updated_ticks = updated.UniversalTime;
        }
    }

    let duration_sec = (end_ticks as f64) / 10_000_000.0;
    let now_ticks = current_windows_filetime_ticks();
    let track_key = crate::lyrics::make_track_key(&artist, &title);

    let position_sec = if let Ok(mut c) = cache().lock() {
        let now_inst = Instant::now();
        let raw_sec = (raw_pos_ticks as f64) / 10_000_000.0;
        let track_changed =
            c.last_track_key != track_key || c.last_target.source_app != source_app;
        let smtc_bumped =
            raw_pos_ticks != c.last_raw_pos_ticks || last_updated_ticks != c.last_updated_ticks;
        let resumed_with_stale_smtc = !track_changed && is_playing && !c.last_is_playing && !smtc_bumped;

        let computed = if track_changed || (smtc_bumped && !resumed_with_stale_smtc) {
            extrapolate_smtc_position_sec(
                raw_pos_ticks,
                last_updated_ticks,
                now_ticks,
                playback_rate,
                duration_sec,
                is_playing,
            )
            .unwrap_or(raw_sec)
        } else if resumed_with_stale_smtc {
            // Player resumed without bumping SMTC LastUpdatedTime: hold frozen position and rebase
            c.last_extrapolated_sec
        } else if is_playing {
            let elapsed = now_inst.duration_since(c.last_observed_instant).as_secs_f64();
            let next = c.last_extrapolated_sec + elapsed * playback_rate.clamp(0.25, 4.0);
            if duration_sec > 0.0 {
                next.min(duration_sec)
            } else {
                next
            }
        } else {
            c.last_extrapolated_sec
        };

        c.last_track_key = track_key;
        c.last_raw_pos_ticks = raw_pos_ticks;
        c.last_updated_ticks = last_updated_ticks;
        c.last_is_playing = is_playing;
        c.last_observed_instant = now_inst;
        c.last_extrapolated_sec = computed;
        computed
    } else {
        extrapolate_smtc_position_sec(
            raw_pos_ticks,
            last_updated_ticks,
            now_ticks,
            playback_rate,
            duration_sec,
            is_playing,
        )
        .unwrap_or((raw_pos_ticks as f64) / 10_000_000.0)
    };

    // Read real WASAPI volume & mute for the playing media app!
    let (app_volume, app_muted) = read_media_app_volume_by_source(&source_app).unwrap_or((100, false));

    let browser_titles = match browser_hint_from_source(&source_app) {
        Some((_, _, proc_needle)) => browser_titles_cache
            .entry(proc_needle)
            .or_insert_with(|| collect_browser_window_titles(proc_needle))
            .clone(),
        None => Vec::new(),
    };
    let (source_key, source_label) = classify_media_source(&source_app, &browser_titles, &title);
    let source_icon_url = resolve_app_icon_data_url(&source_label)
        .or_else(|| resolve_app_icon_data_url(&source_app));

    if let Ok(mut c) = cache().lock() {
        c.last_target = MediaTarget {
            source_app: source_app.clone(),
            source_key: source_key.clone(),
            source_label: source_label.clone(),
            track_title: title.clone(),
        };
    }

    MediaState {
        has_session: !title.is_empty() || is_playing,
        title,
        artist,
        album,
        source_app,
        source_key,
        source_label,
        source_icon_url,
        active_session_id,
        sessions: sessions_list,
        artwork_url,
        is_playing,
        is_live: duration_sec == 0.0 && is_playing,
        position_sec,
        duration_sec,
        shuffle,
        repeat,
        can_shuffle,
        can_repeat,
        can_next,
        can_prev,
        can_seek,
        app_volume,
        app_muted,
        lyrics: Vec::new(),
        lyrics_synced: false,
        lyrics_offset_ms: 0,
        lyrics_status: "idle".into(),
        lyrics_source: None,
    }
}

#[cfg(not(windows))]
pub fn read_smtc_media_state() -> MediaState {
    MediaState::default()
}

#[cfg(windows)]
pub fn send_smtc_command(action: &str) -> AppResult<()> {
    use windows::Media::Control::GlobalSystemMediaTransportControlsSessionManager;

    let _com = SmtcComGuard::init();
    let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .map_err(|e| NaphIsleError::Platform(e.to_string()))?
        .get()
        .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
    let (_, session) = resolve_target_smtc_session(&manager)
        .ok_or_else(|| NaphIsleError::NotFound("No active media session".into()))?;

    match action {
        "play" => {
            let _ = session.TryPlayAsync().and_then(|op| op.get());
        }
        "pause" => {
            let _ = session.TryPauseAsync().and_then(|op| op.get());
        }
        "toggle" => {
            let _ = session.TryTogglePlayPauseAsync().and_then(|op| op.get());
        }
        "next" => {
            let _ = session.TrySkipNextAsync().and_then(|op| op.get());
        }
        "prev" => {
            let _ = session.TrySkipPreviousAsync().and_then(|op| op.get());
        }
        "shuffle" => {
            let cur = session
                .GetPlaybackInfo()
                .ok()
                .and_then(|p| p.IsShuffleActive().ok())
                .and_then(|v| v.Value().ok())
                .unwrap_or(false);
            let _ = session
                .TryChangeShuffleActiveAsync(!cur)
                .and_then(|op| op.get());
        }
        "repeat" => {
            use windows::Media::MediaPlaybackAutoRepeatMode;
            let cur = session
                .GetPlaybackInfo()
                .ok()
                .and_then(|p| p.AutoRepeatMode().ok())
                .and_then(|v| v.Value().ok())
                .map(|m| m.0)
                .unwrap_or(0);
            let next = match cur {
                0 => MediaPlaybackAutoRepeatMode::List,
                2 => MediaPlaybackAutoRepeatMode::Track,
                _ => MediaPlaybackAutoRepeatMode::None,
            };
            let _ = session
                .TryChangeAutoRepeatModeAsync(next)
                .and_then(|op| op.get());
        }
        _ => return Err(NaphIsleError::InvalidInput(format!("unknown action {action}"))),
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn send_smtc_command(_action: &str) -> AppResult<()> {
    Ok(())
}

#[cfg(windows)]
pub fn seek_smtc(position_sec: f64) -> AppResult<()> {
    use windows::Media::Control::GlobalSystemMediaTransportControlsSessionManager;

    let _com = SmtcComGuard::init();
    let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .map_err(|e| NaphIsleError::Platform(e.to_string()))?
        .get()
        .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
    let (_, session) = resolve_target_smtc_session(&manager)
        .ok_or_else(|| NaphIsleError::NotFound("No active media session".into()))?;
    let ticks = (position_sec.max(0.0) * 10_000_000.0).round() as i64;
    let _ = session
        .TryChangePlaybackPositionAsync(ticks)
        .and_then(|op| op.get());
    if let Ok(mut c) = cache().lock() {
        c.last_raw_pos_ticks = ticks;
        c.last_extrapolated_sec = position_sec.max(0.0);
        c.last_observed_instant = Instant::now();
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn seek_smtc(_position_sec: f64) -> AppResult<()> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extrapolate_position_advances_when_playing_and_freezes_when_paused() {
        let base_updated = WINDOWS_TO_UNIX_EPOCH_TICKS + 1_700_000_000 * 10_000_000;
        let now_45s_later = base_updated + 45 * 10_000_000;

        let playing_pos = extrapolate_smtc_position_sec(
            0,
            base_updated,
            now_45s_later,
            1.0,
            217.0,
            true,
        )
        .expect("playing pos");
        assert!((playing_pos - 45.0).abs() < 0.01);

        let paused_pos = extrapolate_smtc_position_sec(
            12 * 10_000_000,
            base_updated,
            now_45s_later,
            1.0,
            217.0,
            false,
        )
        .expect("paused pos");
        assert!((paused_pos - 12.0).abs() < 0.01);

        let clamped = extrapolate_smtc_position_sec(
            200 * 10_000_000,
            base_updated,
            now_45s_later,
            1.0,
            217.0,
            true,
        )
        .expect("clamped");
        assert!((clamped - 217.0).abs() < 0.01);
    }

    #[test]
    fn classify_media_source_detects_native_and_browser_services() {
        assert_eq!(
            classify_media_source("Spotify.exe", &[], "Hong Kong"),
            ("spotify".into(), "Spotify".into())
        );
        assert_eq!(
            classify_media_source(
                "AppleInc.AppleMusicWin_nzyj5cx40ttqa!App",
                &[],
                "Blinding Lights"
            ),
            ("apple-music".into(), "Apple Music".into())
        );
        assert_eq!(
            classify_media_source(
                "Brave",
                &["Hong Kong - YouTube Music - Brave".into()],
                "Hong Kong"
            ),
            ("youtube-music".into(), "YouTube Music".into())
        );
        assert_eq!(
            classify_media_source(
                "chrome.exe",
                &[
                    "Docs - Google Chrome".into(),
                    "Midnight Set - SoundCloud - Google Chrome".into()
                ],
                "Midnight Set"
            ),
            ("soundcloud".into(), "SoundCloud".into())
        );
        assert_eq!(
            classify_media_source("vlc.exe", &[], "clip.mp4"),
            ("vlc".into(), "VLC".into())
        );
    }

    #[test]
    fn pick_active_session_honors_sticky_preference_and_falls_back_cleanly() {
        let sessions = vec![
            ("Spotify.exe".to_string(), true),
            ("Brave.ABC".to_string(), false),
            ("vlc.exe".to_string(), true),
        ];

        // Sticky user pick wins even when paused
        assert_eq!(
            pick_active_session_index(&sessions, Some("Brave.ABC"), Some("Spotify.exe")),
            Some(1)
        );
        // Missing sticky pick falls back to Windows current session
        assert_eq!(
            pick_active_session_index(&sessions, Some("ClosedApp.exe"), Some("vlc.exe")),
            Some(2)
        );
        // No sticky/current falls back to first playing session
        assert_eq!(pick_active_session_index(&sessions, None, None), Some(0));
    }

    #[test]
    fn sort_session_summaries_places_playing_sessions_first() {
        let mut items = vec![
            MediaSessionSummary {
                id: "b".into(),
                source_key: "youtube".into(),
                source_label: "YouTube".into(),
                source_icon_url: None,
                title: "Video".into(),
                artist: String::new(),
                is_playing: false,
            },
            MediaSessionSummary {
                id: "a".into(),
                source_key: "spotify".into(),
                source_label: "Spotify".into(),
                source_icon_url: None,
                title: "Song".into(),
                artist: "Artist".into(),
                is_playing: true,
            },
        ];
        sort_session_summaries(&mut items);
        assert_eq!(items[0].source_label, "Spotify");
        assert_eq!(items[1].source_label, "YouTube");
    }

    #[test]
    fn make_unique_session_id_disambiguates_duplicate_aumids() {
        assert_eq!(make_unique_session_id("Brave.ABC", 0), "Brave.ABC");
        assert_eq!(make_unique_session_id("Brave.ABC", 1), "Brave.ABC#1");
        assert_eq!(make_unique_session_id("Brave.ABC", 2), "Brave.ABC#2");
    }
}
