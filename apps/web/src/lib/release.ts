const DEFAULT_GITHUB_REPO_URL = "https://github.com/naphiertech/NaphIsle";
const CHECKSUMS_FILENAME = "SHA256SUMS.txt" as const;

// Strict SemVer (optional leading "v") with safe prerelease characters only.
const SEMVER_PATTERN =
  /^v?((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*)?)$/;

export interface UnpublishedReleaseAssets {
  published: false;
  version: null;
  tag: null;
  exeFilename: null;
  msiFilename: null;
  checksumsFilename: null;
  exeUrl: null;
  msiUrl: null;
  checksumsUrl: null;
  releaseUrl: string;
  verifyCommand: null;
}

export interface PublishedReleaseAssets {
  published: true;
  version: string;
  tag: string;
  exeFilename: string;
  msiFilename: string;
  checksumsFilename: typeof CHECKSUMS_FILENAME;
  exeUrl: string;
  msiUrl: string;
  checksumsUrl: string;
  releaseUrl: string;
  verifyCommand: string;
}

export type ReleaseAssets = UnpublishedReleaseAssets | PublishedReleaseAssets;

function normalizeRepoUrl(repoUrl?: string): string {
  const trimmed = repoUrl?.trim();
  const base = trimmed && trimmed.length > 0 ? trimmed : DEFAULT_GITHUB_REPO_URL;
  return base.replace(/\/+$/, "");
}

function normalizeReleaseVersion(version: string | null | undefined): string | null {
  if (typeof version !== "string") {
    return null;
  }
  const trimmed = version.trim();
  if (!trimmed) {
    return null;
  }
  const match = SEMVER_PATTERN.exec(trimmed);
  return match?.[1] ?? null;
}

export function getReleaseAssets(
  version: string | null | undefined,
  repoUrl: string = DEFAULT_GITHUB_REPO_URL,
): ReleaseAssets {
  const normalizedRepo = normalizeRepoUrl(repoUrl);
  const normalizedVersion = normalizeReleaseVersion(version);

  if (!normalizedVersion) {
    return {
      published: false,
      version: null,
      tag: null,
      exeFilename: null,
      msiFilename: null,
      checksumsFilename: null,
      exeUrl: null,
      msiUrl: null,
      checksumsUrl: null,
      releaseUrl: `${normalizedRepo}/releases`,
      verifyCommand: null,
    };
  }

  const tag = `v${normalizedVersion}`;
  const downloadBase = `${normalizedRepo}/releases/download/${tag}`;
  const exeFilename = `NaphIsle_${normalizedVersion}_x64-setup.exe`;
  const msiFilename = `NaphIsle_${normalizedVersion}_x64_en-US.msi`;

  return {
    published: true,
    version: normalizedVersion,
    tag,
    exeFilename,
    msiFilename,
    checksumsFilename: CHECKSUMS_FILENAME,
    exeUrl: `${downloadBase}/${exeFilename}`,
    msiUrl: `${downloadBase}/${msiFilename}`,
    checksumsUrl: `${downloadBase}/${CHECKSUMS_FILENAME}`,
    releaseUrl: `${normalizedRepo}/releases/tag/${tag}`,
    verifyCommand: `Get-FileHash .\\${exeFilename} -Algorithm SHA256`,
  };
}
