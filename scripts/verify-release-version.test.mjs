import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  extractCargoPackageVersion,
  normalizeReleaseVersion,
  verifyReleaseVersion,
} from "./verify-release-version.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const cliPath = path.join(__dirname, "verify-release-version.mjs");

function createFixtureRepo({
  rootPkgVersion = "1.0.0",
  tauriVersion = "1.0.0",
  cargoVersion = "1.0.0",
  cargoTomlContent = null,
} = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naphisle-ver-test-"));
  const tauriDir = path.join(dir, "apps", "desktop", "src-tauri");
  fs.mkdirSync(tauriDir, { recursive: true });

  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({ name: "naphisle", version: rootPkgVersion }, null, 2),
    "utf8"
  );
  fs.writeFileSync(
    path.join(tauriDir, "tauri.conf.json"),
    JSON.stringify({ productName: "NaphIsle", version: tauriVersion }, null, 2),
    "utf8"
  );
  fs.writeFileSync(
    path.join(tauriDir, "Cargo.toml"),
    cargoTomlContent ??
      `[package]\nname = "naphisle"\nversion = "${cargoVersion}"\nedition = "2021"\n\n[dependencies]\nserde = { version = "1" }\n`,
    "utf8"
  );

  return {
    dir,
    cleanup() {
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

test("normalizeReleaseVersion strips optional leading v and accepts valid semver including pre-release", () => {
  assert.deepEqual(normalizeReleaseVersion("1.0.0"), {
    ok: true,
    version: "1.0.0",
  });
  assert.deepEqual(normalizeReleaseVersion("v1.0.0"), {
    ok: true,
    version: "1.0.0",
  });
  assert.deepEqual(normalizeReleaseVersion("  v2.3.4-rc.1  "), {
    ok: true,
    version: "2.3.4-rc.1",
  });
  assert.deepEqual(normalizeReleaseVersion("v1.0.0-beta.2+build.42"), {
    ok: true,
    version: "1.0.0-beta.2+build.42",
  });
});

test("normalizeReleaseVersion rejects missing or invalid semver strings", () => {
  for (const invalid of [
    "",
    "   ",
    null,
    undefined,
    "v",
    "1.0",
    "v1.0",
    "1.0.0.0",
    "v01.0.0",
    "V1.0.0",
    "vv1.0.0",
    "1.0.0-",
    "1.0.0+",
    "not-a-version",
    "v1.0.0; echo pwned",
  ]) {
    const result = normalizeReleaseVersion(invalid);
    assert.equal(
      result.ok,
      false,
      `Expected ${JSON.stringify(invalid)} to be rejected`
    );
    assert.ok(result.error && result.error.length > 0);
  }
});

test("verifyReleaseVersion succeeds for exact match, leading v, and pre-release versions", () => {
  const stable = createFixtureRepo({
    rootPkgVersion: "1.0.0",
    tauriVersion: "1.0.0",
    cargoVersion: "1.0.0",
  });
  try {
    const exactRes = verifyReleaseVersion("1.0.0", { rootDir: stable.dir });
    assert.equal(exactRes.ok, true);
    assert.equal(exactRes.expected, "1.0.0");
    assert.equal(exactRes.results.length, 3);
    assert.ok(exactRes.results.every((r) => r.matches));

    const vPrefixedRes = verifyReleaseVersion("v1.0.0", { rootDir: stable.dir });
    assert.equal(vPrefixedRes.ok, true);
    assert.equal(vPrefixedRes.expected, "1.0.0");
  } finally {
    stable.cleanup();
  }

  const prerelease = createFixtureRepo({
    rootPkgVersion: "1.2.0-rc.1",
    tauriVersion: "1.2.0-rc.1",
    cargoVersion: "1.2.0-rc.1",
  });
  try {
    const preRes = verifyReleaseVersion("v1.2.0-rc.1", {
      rootDir: prerelease.dir,
    });
    assert.equal(preRes.ok, true);
    assert.equal(preRes.expected, "1.2.0-rc.1");
  } finally {
    prerelease.cleanup();
  }
});

test("verifyReleaseVersion reports mismatch in each manifest with clear diff table", () => {
  const cases = [
    {
      name: "tauri.conf.json mismatch",
      opts: { rootPkgVersion: "1.0.0", tauriVersion: "1.0.1", cargoVersion: "1.0.0" },
      mismatchedFile: "apps/desktop/src-tauri/tauri.conf.json",
      actual: "1.0.1",
    },
    {
      name: "Cargo.toml mismatch",
      opts: { rootPkgVersion: "1.0.0", tauriVersion: "1.0.0", cargoVersion: "0.9.9" },
      mismatchedFile: "apps/desktop/src-tauri/Cargo.toml",
      actual: "0.9.9",
    },
    {
      name: "root package.json mismatch",
      opts: { rootPkgVersion: "2.0.0", tauriVersion: "1.0.0", cargoVersion: "1.0.0" },
      mismatchedFile: "package.json",
      actual: "2.0.0",
    },
  ];

  for (const tc of cases) {
    const fixture = createFixtureRepo(tc.opts);
    try {
      const res = verifyReleaseVersion("v1.0.0", { rootDir: fixture.dir });
      assert.equal(res.ok, false, tc.name);
      assert.match(res.report, /MISMATCH/);
      assert.ok(
        res.report.includes(tc.mismatchedFile),
        `${tc.name}: report must name ${tc.mismatchedFile}`
      );
      assert.ok(
        res.report.includes(tc.actual),
        `${tc.name}: report must include actual version ${tc.actual}`
      );

      const mismatched = res.results.filter((r) => !r.matches);
      assert.equal(mismatched.length, 1);
      assert.equal(mismatched[0].file, tc.mismatchedFile);
      assert.equal(mismatched[0].actual, tc.actual);
    } finally {
      fixture.cleanup();
    }
  }
});

test("verifyReleaseVersion names every mismatched file when multiple manifests differ", () => {
  const fixture = createFixtureRepo({
    rootPkgVersion: "0.8.0",
    tauriVersion: "0.9.0",
    cargoVersion: "1.0.0",
  });
  try {
    const res = verifyReleaseVersion("v1.0.0", { rootDir: fixture.dir });
    assert.equal(res.ok, false);
    assert.ok(res.report.includes("package.json"));
    assert.ok(res.report.includes("apps/desktop/src-tauri/tauri.conf.json"));
    assert.ok(res.report.includes("0.8.0"));
    assert.ok(res.report.includes("0.9.0"));
    assert.equal(res.results.filter((r) => !r.matches).length, 2);
  } finally {
    fixture.cleanup();
  }
});

test("extractCargoPackageVersion reads only [package] version and ignores comments and other tables", () => {
  const toml = `
# version = "9.9.9"
[workspace]
version = "8.8.8"

[package]
# version = "7.7.7"
name = "naphisle"
version = "1.2.3" # inline comment

[package.metadata]
version = "6.6.6"

[dependencies]
serde = { version = "1.0.0" }
`;
  assert.equal(extractCargoPackageVersion(toml), "1.2.3");

  const withoutPkgVersion = `
[package]
name = "naphisle"

[dependencies]
version = "1.0.0"
`;
  assert.equal(extractCargoPackageVersion(withoutPkgVersion), null);
});

test("CLI exits 0 for matching repo tag and non-zero for mismatch, invalid tag, or missing arg", () => {
  const okRun = spawnSync(process.execPath, [cliPath, "v1.0.0"], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  assert.equal(okRun.status, 0, okRun.stderr);
  assert.match(okRun.stdout, /1\.0\.0/);

  const mismatchRun = spawnSync(process.execPath, [cliPath, "v9.9.9"], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  assert.notEqual(mismatchRun.status, 0);
  assert.ok(mismatchRun.stderr.includes("apps/desktop/src-tauri/tauri.conf.json"));
  assert.ok(mismatchRun.stderr.includes("apps/desktop/src-tauri/Cargo.toml"));
  assert.ok(mismatchRun.stderr.includes("package.json"));

  const invalidRun = spawnSync(process.execPath, [cliPath, "not-semver"], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  assert.notEqual(invalidRun.status, 0);
  assert.match(invalidRun.stderr, /Invalid semantic version/i);

  const missingArgRun = spawnSync(process.execPath, [cliPath], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  assert.notEqual(missingArgRun.status, 0);
  assert.match(missingArgRun.stderr, /Usage:/i);
});
