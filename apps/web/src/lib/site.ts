const rawSiteUrl =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://naphisle.vercel.app";

export const SITE_URL = rawSiteUrl.replace(/\/+$/, "");
export const SITE_NAME = "NaphIsle";
export const SITE_TAGLINE = "The liquid island for Windows";
export const SITE_DESCRIPTION =
  "Synced lyrics, Windows hardware HUDs, quick controls, keyless weather, system vitals, clipboard history, volume mixer, notes, and coding agents — 100% free for personal use, source-available, local-first, and built in Rust.";

export const GITHUB_OWNER = "naphiertech";
export const GITHUB_REPO = "NaphIsle";
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}`;
export const GITHUB_ISSUES_URL = `${GITHUB_REPO_URL}/issues`;
export const GITHUB_ISSUES_NEW_URL = `${GITHUB_REPO_URL}/issues/new`;
export const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases`;
export const GITHUB_LICENSE_URL = `${GITHUB_REPO_URL}/blob/main/LICENSE`;
export const GITHUB_PROFILE_URL = `https://github.com/${GITHUB_OWNER}`;
export const LINKEDIN_URL =
  "https://www.linkedin.com/in/naphier-awalie-0551983b5/";
export const CREATOR_WEBSITE_URL = "https://www.naphierawalie.tech/";

export const LEGAL_LAST_UPDATED = "December 25, 2026";

// Flip to "1.0.0" (or set NEXT_PUBLIC_RELEASE_VERSION=1.0.0) after publishing the Draft GitHub Release to atomically activate live downloads on /download and /whats-new.
export const PUBLISHED_RELEASE_VERSION: string | null =
  process.env.NEXT_PUBLIC_RELEASE_VERSION?.trim() || null;
export const PUBLISHED_RELEASE_DATE =
  process.env.NEXT_PUBLIC_RELEASE_DATE?.trim() || LEGAL_LAST_UPDATED;
