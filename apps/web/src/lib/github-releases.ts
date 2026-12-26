const DEFAULT_GITHUB_REPO_URL = "https://github.com/naphiertech/NaphIsle";
const DEFAULT_GITHUB_OWNER = "naphiertech";
const DEFAULT_GITHUB_REPO = "NaphIsle";
const CHECKSUMS_FILENAME = "SHA256SUMS.txt" as const;

const SEMVER_PATTERN =
  /^v?((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*)?)$/;

const SKIP_SECTION_PATTERN =
  /^(install instructions|windows smartscreen|sha-?256 checksums|verification|checksums)/i;

export interface LiveGitHubRelease {
  version: string;
  tag: string;
  headline: string;
  publishedDate: string;
  highlights: string[];
  exeFilename: string;
  msiFilename: string;
  checksumsFilename: typeof CHECKSUMS_FILENAME;
  exeUrl: string;
  msiUrl: string;
  checksumsUrl: string;
  releaseUrl: string;
  verifyCommand: string;
}

interface RawGitHubAsset {
  name?: unknown;
  browser_download_url?: unknown;
}

interface RawGitHubRelease {
  tag_name?: unknown;
  name?: unknown;
  body?: unknown;
  draft?: unknown;
  prerelease?: unknown;
  published_at?: unknown;
  created_at?: unknown;
  html_url?: unknown;
  assets?: unknown;
}

function normalizeRepoUrl(repoUrl?: string): string {
  const trimmed = repoUrl?.trim();
  return (trimmed && trimmed.length > 0 ? trimmed : DEFAULT_GITHUB_REPO_URL).replace(
    /\/+$/,
    "",
  );
}

function normalizeVersion(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const match = SEMVER_PATTERN.exec(raw.trim());
  return match?.[1] ?? null;
}

function stripInlineMarkdownAndHtml(line: string): string {
  return line
    .replace(/<[^>]*>/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractHighlightsFromReleaseBody(body: string | null | undefined): string[] {
  if (typeof body !== "string" || !body.trim()) {
    return [];
  }

  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const highlightedBullets: string[] = [];
  const generalBullets: string[] = [];

  let inHighlights = false;
  let inSkippedSection = false;
  let inCodeFence = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith("```")) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    const headingMatch = /^#{1,3}\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const headingText = stripInlineMarkdownAndHtml(headingMatch[1] ?? "");
      inHighlights = /^highlights\b|^what'?s new\b|^changes\b/i.test(headingText);
      inSkippedSection = SKIP_SECTION_PATTERN.test(headingText);
      continue;
    }

    if (inSkippedSection) continue;

    const bulletMatch = /^(?:[-*+]\s+|\d+\.\s+)(.+)$/.exec(trimmed);
    if (!bulletMatch) continue;

    const cleaned = stripInlineMarkdownAndHtml(bulletMatch[1] ?? "");
    if (!cleaned) continue;

    if (inHighlights) {
      highlightedBullets.push(cleaned);
    } else {
      generalBullets.push(cleaned);
    }
  }

  const chosen = highlightedBullets.length > 0 ? highlightedBullets : generalBullets;
  return chosen.slice(0, 8);
}

function formatReleaseDate(rawDate: unknown): string {
  if (typeof rawDate !== "string" || !rawDate.trim()) {
    return "Windows 10 & 11";
  }
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    return "Windows 10 & 11";
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

function isSafeRepoUrl(url: unknown, normalizedRepo: string): url is string {
  return typeof url === "string" && url.startsWith(`${normalizedRepo}/`);
}

export function parseGitHubReleasesPayload(
  raw: unknown,
  repoUrl: string = DEFAULT_GITHUB_REPO_URL,
): LiveGitHubRelease[] {
  if (!Array.isArray(raw)) return [];
  const normalizedRepo = normalizeRepoUrl(repoUrl);
  const results: LiveGitHubRelease[] = [];

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rel = item as RawGitHubRelease;
    if (rel.draft === true || rel.prerelease === true) continue;

    const version = normalizeVersion(rel.tag_name);
    if (!version) continue;

    const tag = `v${version}`;
    const downloadBase = `${normalizedRepo}/releases/download/${tag}`;
    const defaultExeName = `NaphIsle_${version}_x64-setup.exe`;
    const defaultMsiName = `NaphIsle_${version}_x64_en-US.msi`;

    const assets = Array.isArray(rel.assets) ? (rel.assets as RawGitHubAsset[]) : [];
    const exeAsset = assets.find(
      (a) =>
        typeof a?.name === "string" &&
        a.name.endsWith("-setup.exe") &&
        isSafeRepoUrl(a.browser_download_url, normalizedRepo),
    );
    const msiAsset = assets.find(
      (a) =>
        typeof a?.name === "string" &&
        a.name.endsWith(".msi") &&
        isSafeRepoUrl(a.browser_download_url, normalizedRepo),
    );
    const sumsAsset = assets.find(
      (a) =>
        a?.name === CHECKSUMS_FILENAME &&
        isSafeRepoUrl(a.browser_download_url, normalizedRepo),
    );

    const exeFilename =
      typeof exeAsset?.name === "string" ? exeAsset.name : defaultExeName;
    const msiFilename =
      typeof msiAsset?.name === "string" ? msiAsset.name : defaultMsiName;

    const exeUrl = isSafeRepoUrl(exeAsset?.browser_download_url, normalizedRepo)
      ? exeAsset.browser_download_url
      : `${downloadBase}/${exeFilename}`;
    const msiUrl = isSafeRepoUrl(msiAsset?.browser_download_url, normalizedRepo)
      ? msiAsset.browser_download_url
      : `${downloadBase}/${msiFilename}`;
    const checksumsUrl = isSafeRepoUrl(
      sumsAsset?.browser_download_url,
      normalizedRepo,
    )
      ? sumsAsset.browser_download_url
      : `${downloadBase}/${CHECKSUMS_FILENAME}`;

    const releaseUrl = isSafeRepoUrl(rel.html_url, normalizedRepo)
      ? rel.html_url
      : `${normalizedRepo}/releases/tag/${tag}`;

    const rawHeadline =
      typeof rel.name === "string" && rel.name.trim().length > 0
        ? stripInlineMarkdownAndHtml(rel.name)
        : `NaphIsle ${tag}`;

    const highlights = extractHighlightsFromReleaseBody(
      typeof rel.body === "string" ? rel.body : "",
    );

    results.push({
      version,
      tag,
      headline: rawHeadline,
      publishedDate: formatReleaseDate(rel.published_at ?? rel.created_at),
      highlights,
      exeFilename,
      msiFilename,
      checksumsFilename: CHECKSUMS_FILENAME,
      exeUrl,
      msiUrl,
      checksumsUrl,
      releaseUrl,
      verifyCommand: `Get-FileHash .\\${exeFilename} -Algorithm SHA256`,
    });
  }

  return results;
}

export async function fetchPublishedGitHubReleases({
  owner = DEFAULT_GITHUB_OWNER,
  repo = DEFAULT_GITHUB_REPO,
  repoUrl = DEFAULT_GITHUB_REPO_URL,
  revalidateSeconds = 300,
}: {
  owner?: string;
  repo?: string;
  repoUrl?: string;
  revalidateSeconds?: number;
} = {}): Promise<LiveGitHubRelease[]> {
  try {
    const res = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/releases?per_page=10`,
      {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "NaphIsle-Web/1.0",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        next: { revalidate: revalidateSeconds },
        signal: AbortSignal.timeout(5_000),
      } as RequestInit,
    );
    if (!res.ok) return [];
    const data: unknown = await res.json();
    return parseGitHubReleasesPayload(data, repoUrl);
  } catch {
    return [];
  }
}
