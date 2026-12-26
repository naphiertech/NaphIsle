import test from "node:test";
import assert from "node:assert/strict";
import {
  extractHighlightsFromReleaseBody,
  parseGitHubReleasesPayload,
} from "./github-releases.ts";

test("extractHighlightsFromReleaseBody pulls clean highlights and skips SmartScreen/SHA-256 boilerplate", () => {
  const body = `## Highlights

- Branded Windows **installer** with \`currentUser\` mode.
- Added [in-app updater](https://naphisle.vercel.app) with <script>alert(1)</script> zero telemetry.

## Install Instructions

1. Download and run NaphIsle_1.0.0_x64-setup.exe.

## Windows SmartScreen & Integrity Verification

- Click More info -> Run anyway.

## SHA-256 Checksums

| File | SHA-256 |
| --- | --- |
| NaphIsle_1.0.0_x64-setup.exe | abc123 |
`;

  const highlights = extractHighlightsFromReleaseBody(body);
  assert.deepEqual(highlights, [
    "Branded Windows installer with currentUser mode.",
    "Added in-app updater with alert(1) zero telemetry.",
  ]);
});

test("parseGitHubReleasesPayload skips drafts/prereleases, picks actual assets, and rejects spoofed URLs", () => {
  const payload = [
    {
      tag_name: "v1.2.0-rc.1",
      draft: false,
      prerelease: true,
      name: "RC",
      body: "## Highlights\n- Beta",
    },
    {
      tag_name: "v1.1.0",
      draft: true,
      prerelease: false,
      name: "Draft",
      body: "## Highlights\n- Draft",
    },
    {
      tag_name: "v1.0.0",
      draft: false,
      prerelease: false,
      name: "NaphIsle v1.0.0",
      published_at: "2026-12-26T02:30:00Z",
      html_url: "https://github.com/naphiertech/NaphIsle/releases/tag/v1.0.0",
      body: "## Highlights\n- First public Windows installer.",
      assets: [
        {
          name: "NaphIsle_1.0.0_x64-setup.exe",
          browser_download_url:
            "https://github.com/naphiertech/NaphIsle/releases/download/v1.0.0/NaphIsle_1.0.0_x64-setup.exe",
        },
        {
          name: "NaphIsle_1.0.0_x64_en-US.msi",
          browser_download_url: "https://evil.example/fake.msi",
        },
        {
          name: "SHA256SUMS.txt",
          browser_download_url:
            "https://github.com/naphiertech/NaphIsle/releases/download/v1.0.0/SHA256SUMS.txt",
        },
      ],
    },
  ];

  const releases = parseGitHubReleasesPayload(payload);
  assert.equal(releases.length, 1);
  assert.equal(releases[0]?.version, "1.0.0");
  assert.equal(releases[0]?.tag, "v1.0.0");
  assert.equal(releases[0]?.publishedDate, "December 26, 2026");
  assert.deepEqual(releases[0]?.highlights, [
    "First public Windows installer.",
  ]);
  assert.equal(
    releases[0]?.exeUrl,
    "https://github.com/naphiertech/NaphIsle/releases/download/v1.0.0/NaphIsle_1.0.0_x64-setup.exe",
  );
  // Spoofed MSI URL must be rejected and fall back to safe GitHub URL
  assert.equal(
    releases[0]?.msiUrl,
    "https://github.com/naphiertech/NaphIsle/releases/download/v1.0.0/NaphIsle_1.0.0_x64_en-US.msi",
  );
  assert.equal(
    releases[0]?.verifyCommand,
    "Get-FileHash .\\NaphIsle_1.0.0_x64-setup.exe -Algorithm SHA256",
  );
});
