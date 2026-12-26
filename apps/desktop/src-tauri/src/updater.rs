use serde::{Deserialize, Serialize};

use crate::lyrics::winhttp_get_https;

pub const DEFAULT_RELEASES_URL: &str = "https://github.com/naphiertech/NaphIsle/releases";
const RELEASES_API_HOST: &str = "api.github.com";
const RELEASES_API_PATH: &str = "/repos/naphiertech/NaphIsle/releases/latest";

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub status: String,
    pub current_version: String,
    pub latest_version: Option<String>,
    pub release_url: Option<String>,
    pub release_notes: Option<String>,
    pub error: Option<String>,
}

const MAX_RELEASE_NOTES_LINES: usize = 3;
const MAX_RELEASE_NOTES_CHARS: usize = 240;

fn summarize_release_notes(body: Option<&str>) -> Option<String> {
    let raw = body?;
    let mut lines = raw
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty());

    let mut kept: Vec<&str> = Vec::with_capacity(MAX_RELEASE_NOTES_LINES);
    for _ in 0..MAX_RELEASE_NOTES_LINES {
        if let Some(line) = lines.next() {
            kept.push(line);
        } else {
            break;
        }
    }
    if kept.is_empty() {
        return None;
    }

    let has_more_lines = lines.next().is_some();
    let joined = kept.join("\n");
    let char_count = joined.chars().count();
    if char_count > MAX_RELEASE_NOTES_CHARS {
        let truncated: String = joined.chars().take(MAX_RELEASE_NOTES_CHARS).collect();
        Some(format!("{}…", truncated.trim_end()))
    } else if has_more_lines {
        Some(format!("{joined}…"))
    } else {
        Some(joined)
    }
}

fn parse_semver_tuple(raw: &str) -> Option<(u64, u64, u64)> {
    let trimmed = raw.trim().trim_start_matches(['v', 'V']);
    let core = trimmed.split(['-', '+']).next()?.trim();
    let mut parts = core.split('.');
    let major = parts.next()?.parse::<u64>().ok()?;
    let minor = parts.next()?.parse::<u64>().ok()?;
    let patch = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    if parts.next().is_some() {
        return None;
    }
    Some((major, minor, patch))
}

fn normalize_version_label(raw: &str) -> String {
    raw.trim().trim_start_matches(['v', 'V']).to_string()
}

pub fn is_newer_version(current: &str, candidate: &str) -> Option<bool> {
    let cur = parse_semver_tuple(current)?;
    let cand = parse_semver_tuple(candidate)?;
    Some(cand > cur)
}

#[derive(Debug, Deserialize)]
struct GitHubLatestRelease {
    tag_name: Option<String>,
    html_url: Option<String>,
    body: Option<String>,
}

pub fn parse_github_release_response(current: &str, body: &str) -> UpdateCheckResult {
    let current_clean = normalize_version_label(current);
    let parsed: GitHubLatestRelease = match serde_json::from_str(body) {
        Ok(val) => val,
        Err(_) => {
            return UpdateCheckResult {
                status: "error".into(),
                current_version: current_clean,
                latest_version: None,
                release_url: Some(DEFAULT_RELEASES_URL.into()),
                release_notes: None,
                error: Some("Unable to read release metadata from GitHub.".into()),
            };
        }
    };

    let Some(tag_raw) = parsed.tag_name.filter(|t| !t.trim().is_empty()) else {
        return UpdateCheckResult {
            status: "error".into(),
            current_version: current_clean,
            latest_version: None,
            release_url: Some(DEFAULT_RELEASES_URL.into()),
            release_notes: None,
            error: Some("GitHub release response did not include a version tag.".into()),
        };
    };

    let safe_url = parsed
        .html_url
        .filter(|u| u.starts_with("https://github.com/naphiertech/NaphIsle/"))
        .unwrap_or_else(|| DEFAULT_RELEASES_URL.into());

    let notes = summarize_release_notes(parsed.body.as_deref());
    let latest_clean = normalize_version_label(&tag_raw);
    match is_newer_version(&current_clean, &latest_clean) {
        Some(true) => UpdateCheckResult {
            status: "update-available".into(),
            current_version: current_clean,
            latest_version: Some(latest_clean),
            release_url: Some(safe_url),
            release_notes: notes,
            error: None,
        },
        Some(false) => UpdateCheckResult {
            status: "up-to-date".into(),
            current_version: current_clean,
            latest_version: Some(latest_clean),
            release_url: Some(safe_url),
            release_notes: notes,
            error: None,
        },
        None => UpdateCheckResult {
            status: "error".into(),
            current_version: current_clean,
            latest_version: Some(latest_clean),
            release_url: Some(safe_url),
            release_notes: None,
            error: Some("Received an unrecognized version tag.".into()),
        },
    }
}

/// Strictly on-demand update check triggered only when the user clicks
/// "Check for Updates". Zero automatic background network polling.
pub fn check_for_updates_blocking(current: &str) -> UpdateCheckResult {
    let current_clean = normalize_version_label(current);
    let Some((status, body)) = winhttp_get_https(RELEASES_API_HOST, RELEASES_API_PATH) else {
        return UpdateCheckResult {
            status: "error".into(),
            current_version: current_clean,
            latest_version: None,
            release_url: Some(DEFAULT_RELEASES_URL.into()),
            release_notes: None,
            error: Some("Could not reach GitHub — check your internet connection.".into()),
        };
    };
    if status == 404 {
        return UpdateCheckResult {
            status: "up-to-date".into(),
            current_version: current_clean.clone(),
            latest_version: Some(current_clean),
            release_url: Some(DEFAULT_RELEASES_URL.into()),
            release_notes: None,
            error: None,
        };
    }
    if !(200..300).contains(&status) {
        return UpdateCheckResult {
            status: "error".into(),
            current_version: current_clean,
            latest_version: None,
            release_url: Some(DEFAULT_RELEASES_URL.into()),
            release_notes: None,
            error: Some(format!("GitHub returned HTTP {status} — try again later.")),
        };
    }
    parse_github_release_response(&current_clean, &body)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_semver_tags_accurately() {
        assert_eq!(is_newer_version("1.0.0", "v1.0.1"), Some(true));
        assert_eq!(is_newer_version("1.0.0", "v1.1.0"), Some(true));
        assert_eq!(is_newer_version("1.0.0", "2.0.0"), Some(true));
        assert_eq!(is_newer_version("1.0.0", "v1.0.0"), Some(false));
        assert_eq!(is_newer_version("1.2.0", "v1.1.9"), Some(false));
        assert_eq!(is_newer_version("1.0.0", "v1.0.1-beta.1"), Some(true));
        assert_eq!(is_newer_version("1.0.0", "v1.0.0-rc.1"), Some(false));
        assert_eq!(is_newer_version("1.0.0", "  V1.0.2+build.9  "), Some(true));
        assert_eq!(is_newer_version("1.0", "1.1"), Some(true));
        assert_eq!(is_newer_version("1.0.0", "1.0"), Some(false));
        assert_eq!(is_newer_version("1.0.0", "not-a-version"), None);
        assert_eq!(is_newer_version("1.0.0", ""), None);
        assert_eq!(is_newer_version("1.0.0", "v"), None);
        assert_eq!(is_newer_version("1.0.0", "1"), None);
        assert_eq!(is_newer_version("1.0.0", "1.2.3.4"), None);
        assert_eq!(is_newer_version("1.0.0", "1.a.0"), None);
    }

    #[test]
    fn parses_github_release_payload_and_rejects_unsafe_urls() {
        let newer_json = r#"{
            "tag_name": "v1.1.0",
            "html_url": "https://github.com/naphiertech/NaphIsle/releases/tag/v1.1.0"
        }"#;
        let res = parse_github_release_response("1.0.0", newer_json);
        assert_eq!(res.status, "update-available");
        assert_eq!(res.latest_version.as_deref(), Some("1.1.0"));
        assert_eq!(
            res.release_url.as_deref(),
            Some("https://github.com/naphiertech/NaphIsle/releases/tag/v1.1.0")
        );
        assert_eq!(res.release_notes, None);

        let same_json = r#"{
            "tag_name": "v1.0.0",
            "html_url": "https://github.com/naphiertech/NaphIsle/releases/tag/v1.0.0"
        }"#;
        let up_to_date = parse_github_release_response("1.0.0", same_json);
        assert_eq!(up_to_date.status, "up-to-date");
        assert_eq!(up_to_date.latest_version.as_deref(), Some("1.0.0"));

        let bad_url_json = r#"{
            "tag_name": "v2.0.0",
            "html_url": "javascript:alert(1)"
        }"#;
        let safe = parse_github_release_response("1.0.0", bad_url_json);
        assert_eq!(safe.status, "update-available");
        assert_eq!(
            safe.release_url.as_deref(),
            Some("https://github.com/naphiertech/NaphIsle/releases")
        );

        let spoofed_url_json = r#"{
            "tag_name": "v2.0.0",
            "html_url": "https://github.com/naphiertech/NaphIsleEvil/releases/tag/v2.0.0"
        }"#;
        let spoofed = parse_github_release_response("1.0.0", spoofed_url_json);
        assert_eq!(
            spoofed.release_url.as_deref(),
            Some("https://github.com/naphiertech/NaphIsle/releases")
        );

        let missing_tag = parse_github_release_response("1.0.0", r#"{"tag_name": "   "}"#);
        assert_eq!(missing_tag.status, "error");
        assert!(missing_tag.error.is_some());

        let bad_tag = parse_github_release_response("1.0.0", r#"{"tag_name": "nightly"}"#);
        assert_eq!(bad_tag.status, "error");
        assert!(bad_tag.error.is_some());

        let malformed = parse_github_release_response("1.0.0", "{ bad json");
        assert_eq!(malformed.status, "error");
        assert!(malformed.error.is_some());
    }

    #[test]
    fn extracts_and_safely_truncates_release_notes_summary() {
        let concise = r#"{
            "tag_name": "v1.1.0",
            "html_url": "https://github.com/naphiertech/NaphIsle/releases/tag/v1.1.0",
            "body": "\n  ## Highlights  \n\n- Faster wake animation\n- Fixed tray menu focus\n"
        }"#;
        let res = parse_github_release_response("1.0.0", concise);
        assert_eq!(
            res.release_notes.as_deref(),
            Some("## Highlights\n- Faster wake animation\n- Fixed tray menu focus")
        );
        let serialized = serde_json::to_value(&res).expect("serialize UpdateCheckResult");
        assert_eq!(
            serialized["releaseNotes"].as_str(),
            Some("## Highlights\n- Faster wake animation\n- Fixed tray menu focus")
        );

        let empty_body = r#"{
            "tag_name": "v1.1.0",
            "body": "   \r\n\t  "
        }"#;
        let res_empty = parse_github_release_response("1.0.0", empty_body);
        assert_eq!(res_empty.release_notes, None);

        let many_lines = r#"{
            "tag_name": "v1.1.0",
            "body": "Line 1\nLine 2\nLine 3\nLine 4\nLine 5"
        }"#;
        let res_many = parse_github_release_response("1.0.0", many_lines);
        assert_eq!(
            res_many.release_notes.as_deref(),
            Some("Line 1\nLine 2\nLine 3…")
        );

        let long_unicode = format!(
            r#"{{"tag_name": "v1.1.0", "body": "{}"}}"#,
            "🚀 NaphIsle ".repeat(40)
        );
        let res_long = parse_github_release_response("1.0.0", &long_unicode);
        let notes = res_long.release_notes.expect("truncated notes present");
        assert!(notes.ends_with('…'));
        assert!(notes.chars().count() <= 241);
    }

    #[test]
    fn http_user_agent_includes_package_version() {
        let expected_prefix = concat!("NaphIsle/", env!("CARGO_PKG_VERSION"));
        assert!(
            crate::lyrics::APP_USER_AGENT.starts_with(expected_prefix),
            "User-Agent '{}' should start with '{}'",
            crate::lyrics::APP_USER_AGENT,
            expected_prefix
        );
    }
}
