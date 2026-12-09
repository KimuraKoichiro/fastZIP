use std::time::Duration;

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReleaseInfo {
    pub version: String,
    pub download_url: String,
    pub body: String,
}

const LATEST_RELEASE_API_URL: &str =
    "https://api.github.com/repos/KimuraKoichiro/fastZIP/releases/latest";
const LATEST_RELEASE_FALLBACK_URL: &str =
    "https://github.com/KimuraKoichiro/fastZIP/releases/latest";

pub fn check_latest_release() -> Result<Option<ReleaseInfo>> {
    let current = env!("CARGO_PKG_VERSION");
    let user_agent = format!("FastZIP/{}", current);

    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(10))
        .build();

    let response = agent
        .get(LATEST_RELEASE_API_URL)
        .set("User-Agent", &user_agent)
        .set("Accept", "application/vnd.github+json")
        .call()
        .with_context(|| "Failed to contact GitHub for update check")?;

    let body: String = response
        .into_string()
        .with_context(|| "Failed to read GitHub response")?;

    parse_release_info(&body, current)
}

fn parse_release_info(json_body: &str, current_version: &str) -> Result<Option<ReleaseInfo>> {
    let payload: serde_json::Value =
        serde_json::from_str(json_body).with_context(|| "Invalid GitHub release JSON")?;

    let tag = payload
        .get("tag_name")
        .and_then(|v| v.as_str())
        .unwrap_or("0.0.0")
        .trim_start_matches('v')
        .to_string();

    if !is_newer(&tag, current_version) {
        return Ok(None);
    }

    let download_url = payload
        .get("html_url")
        .and_then(|v| v.as_str())
        .unwrap_or(LATEST_RELEASE_FALLBACK_URL)
        .to_string();

    let changelog = payload
        .get("body")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();

    Ok(Some(ReleaseInfo {
        version: tag,
        download_url,
        body: changelog,
    }))
}

fn is_newer(latest: &str, current: &str) -> bool {
    parse_semver(latest) > parse_semver(current)
}

fn parse_semver(v: &str) -> (u32, u32, u32) {
    let mut parts = v
        .split(|c: char| !c.is_ascii_digit())
        .filter(|s| !s.is_empty());
    let major: u32 = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    let minor: u32 = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    let patch: u32 = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    (major, minor, patch)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_release_info_decodes_escaped_notes() {
        let json = r#"{"tag_name": "v0.4.0", "html_url": "https://github.com/KimuraKoichiro/fastZIP/releases/tag/v0.4.0", "body": "Release notes:\n- Feature A\n- Bug fix B"}"#;
        let info = parse_release_info(json, "0.3.0").unwrap().unwrap();
        assert_eq!(info.version, "0.4.0");
        assert_eq!(
            info.download_url,
            "https://github.com/KimuraKoichiro/fastZIP/releases/tag/v0.4.0"
        );
        assert_eq!(info.body, "Release notes:\n- Feature A\n- Bug fix B");
    }

    #[test]
    fn test_parse_release_info_returns_none_for_same_or_older() {
        let json = r#"{"tag_name": "v0.3.0", "html_url": "https://example.com", "body": ""}"#;
        assert!(parse_release_info(json, "0.3.0").unwrap().is_none());
    }

    #[test]
    fn test_semver_comparison() {
        assert!(is_newer("0.2.0", "0.1.0"));
        assert!(is_newer("1.0.0", "0.9.9"));
        assert!(!is_newer("0.1.0", "0.1.0"));
        assert!(!is_newer("0.0.9", "0.1.0"));
        assert!(is_newer("0.1.1", "0.1.0"));
    }

    #[test]
    fn test_strips_v_prefix() {
        assert!(is_newer("v0.2.0", "0.1.0"));
    }
}
