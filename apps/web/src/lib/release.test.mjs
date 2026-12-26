import test from "node:test";
import assert from "node:assert/strict";
import { getReleaseAssets } from "./release.ts";

test("returns unpublished state for null, undefined, and blank version strings", () => {
  for (const input of [null, undefined, "", "   ", "\t\n"]) {
    const assets = getReleaseAssets(input);
    assert.equal(assets.published, false, `Expected unpublished for ${JSON.stringify(input)}`);
    assert.equal(assets.version, null);
    assert.equal(assets.tag, null);
    assert.equal(assets.exeFilename, null);
    assert.equal(assets.msiFilename, null);
    assert.equal(assets.checksumsFilename, null);
    assert.equal(assets.exeUrl, null);
    assert.equal(assets.msiUrl, null);
    assert.equal(assets.checksumsUrl, null);
    assert.equal(assets.verifyCommand, null);
    assert.equal(assets.releaseUrl, "https://github.com/naphiertech/NaphIsle/releases");
  }
});

test("returns exact Tauri v2 Windows filenames, GitHub release URLs, and PowerShell verify command for 1.0.0", () => {
  const assets = getReleaseAssets("1.0.0");

  assert.equal(assets.published, true);
  assert.equal(assets.version, "1.0.0");
  assert.equal(assets.tag, "v1.0.0");
  assert.equal(assets.exeFilename, "NaphIsle_1.0.0_x64-setup.exe");
  assert.equal(assets.msiFilename, "NaphIsle_1.0.0_x64_en-US.msi");
  assert.equal(assets.checksumsFilename, "SHA256SUMS.txt");
  assert.equal(
    assets.exeUrl,
    "https://github.com/naphiertech/NaphIsle/releases/download/v1.0.0/NaphIsle_1.0.0_x64-setup.exe",
  );
  assert.equal(
    assets.msiUrl,
    "https://github.com/naphiertech/NaphIsle/releases/download/v1.0.0/NaphIsle_1.0.0_x64_en-US.msi",
  );
  assert.equal(
    assets.checksumsUrl,
    "https://github.com/naphiertech/NaphIsle/releases/download/v1.0.0/SHA256SUMS.txt",
  );
  assert.equal(
    assets.releaseUrl,
    "https://github.com/naphiertech/NaphIsle/releases/tag/v1.0.0",
  );
  assert.equal(
    assets.verifyCommand,
    "Get-FileHash .\\NaphIsle_1.0.0_x64-setup.exe -Algorithm SHA256",
  );
});

test("normalizes leading v and surrounding whitespace identically to bare semver", () => {
  const fromPrefixed = getReleaseAssets("  v1.0.0  ");
  const fromBare = getReleaseAssets("1.0.0");

  assert.deepEqual(fromPrefixed, fromBare);
});

test("rejects invalid, partial, or unsafe version strings as unpublished", () => {
  const invalidVersions = [
    "latest",
    "coming-soon",
    "1.0",
    "v1",
    "1.0.0.0",
    "vv1.0.0",
    "01.0.0",
    "1.0.0 beta",
    "1.0.0/../../evil",
    "1.0.0?download=1",
    "1.0.0; Start-Process calc",
    "v1.0.0\n1.0.1",
  ];

  for (const invalid of invalidVersions) {
    const assets = getReleaseAssets(invalid);
    assert.equal(assets.published, false, `Expected invalid version to be rejected: ${invalid}`);
    assert.equal(assets.exeUrl, null);
    assert.equal(assets.verifyCommand, null);
  }
});

test("uses custom repoUrl and strips trailing slashes cleanly", () => {
  const published = getReleaseAssets("v2.3.4", "https://github.com/example/NaphIsle///");
  assert.equal(published.published, true);
  assert.equal(
    published.exeUrl,
    "https://github.com/example/NaphIsle/releases/download/v2.3.4/NaphIsle_2.3.4_x64-setup.exe",
  );
  assert.equal(
    published.msiUrl,
    "https://github.com/example/NaphIsle/releases/download/v2.3.4/NaphIsle_2.3.4_x64_en-US.msi",
  );
  assert.equal(
    published.checksumsUrl,
    "https://github.com/example/NaphIsle/releases/download/v2.3.4/SHA256SUMS.txt",
  );
  assert.equal(
    published.releaseUrl,
    "https://github.com/example/NaphIsle/releases/tag/v2.3.4",
  );

  const unpublished = getReleaseAssets(null, "https://github.com/example/NaphIsle/");
  assert.equal(unpublished.published, false);
  assert.equal(unpublished.releaseUrl, "https://github.com/example/NaphIsle/releases");
});
