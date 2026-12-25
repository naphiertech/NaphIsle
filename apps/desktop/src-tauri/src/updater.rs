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
    pub error: Option<String>,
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
            error: Some("GitHub release response did not include a version tag.".into()),
        };
    };

    let safe_url = parsed
        .html_url
        .filter(|u| u.starts_with("https://github.com/naphiertech/NaphIsle/"))
        .unwrap_or_else(|| DEFAULT_RELEASES_URL.into());

    let latest_clean = normalize_version_label(&tag_raw);
    match is_newer_version(&current_clean, &latest_clean) {
        Some(true) => UpdateCheckResult {
            status: "update-available".into(),
            current_version: current_clean,
            latest_version: Some(latest_clean),
            release_url: Some(safe_url),
            error: None,
        },
        Some(false) => UpdateCheckResult {
            status: "up-to-date".into(),
            current_version: current_clean,
            latest_version: Some(latest_clean),
            release_url: Some(safe_url),
            error: None,
        },
        None => UpdateCheckResult {
            status: "error".into(),
            current_version: current_clean,
            latest_version: Some(latest_clean),
            release_url: Some(safe_url),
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
            error: Some("Could not reach GitHub — check your internet connection.".into()),
        };
    };
    if status == 404 {
        return UpdateCheckResult {
            status: "up-to-date".into(),
            current_version: current_clean.clone(),
            latest_version: Some(current_clean),
            release_url: Some(DEFAULT_RELEASES_URL.into()),
            error: None,
        };
    }
    if !(200..300).contains(&status) {
        return UpdateCheckResult {
            status: "error".into(),
            current_version: current_clean,
            latest_version: None,
            release_url: Some(DEFAULT_RELEASES_URL.into()),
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
        assert_eq!(is_newer_version("1.0.0", "not-a-version"), None);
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

        let malformed = parse_github_release_response("1.0.0", "{ bad json");
        assert_eq!(malformed.status, "error");
        assert!(malformed.error.is_some());
    }
}
