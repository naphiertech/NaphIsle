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

function loadWorkflowText(relativePath) {
  const fullPath = path.join(repoRoot, relativePath);
  assert.ok(fs.existsSync(fullPath), `Missing workflow file: ${relativePath}`);
  return fs.readFileSync(fullPath, "utf8");
}

function assertValidYamlIfPyYamlAvailable(relativePath) {
  const fullPath = path.join(repoRoot, relativePath);
  const check = spawnSync(
    "python",
    [
      "-c",
      "import sys, yaml; data = yaml.safe_load(open(sys.argv[1], encoding='utf-8')); assert isinstance(data, dict) and 'jobs' in data",
      fullPath,
    ],
    { encoding: "utf8" }
  );
  if (check.error || (check.status !== 0 && /ModuleNotFoundError: No module named 'yaml'/.test(check.stderr))) {
    return;
  }
  assert.equal(
    check.status,
    0,
    `${relativePath} failed YAML parse:\n${check.stderr || check.stdout}`
  );
}

function extractRunBlocks(content) {
  const lines = content.split(/\r?\n/);
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const singleMatch = line.match(/^(\s*)run:\s*(.+)$/);
    if (!singleMatch) continue;
    const indent = singleMatch[1].length;
    const rhs = singleMatch[2].trim();
    if (/^[|>][+-]?$/.test(rhs)) {
      const body = [];
      for (let j = i + 1; j < lines.length; j++) {
        const next = lines[j];
        if (next.trim() === "") {
          body.push("");
          continue;
        }
        const nextIndent = next.match(/^(\s*)/)[1].length;
        if (nextIndent <= indent) {
          i = j - 1;
          break;
        }
        body.push(next);
        i = j;
      }
      blocks.push(body.join("\n"));
    } else {
      blocks.push(rhs);
    }
  }
  return blocks;
}

function assertNoWorkflowSecurityOrShellPitfalls(relativePath, content) {
  assert.equal(
    content.includes("\t"),
    false,
    `${relativePath}: YAML must not contain tab characters`
  );
  assert.doesNotMatch(
    content,
    /^\s*if:\s*.*\bsecrets\./m,
    `${relativePath}: GitHub Actions forbids referencing secrets.* inside step/job if: expressions`
  );
  for (const runBlock of extractRunBlocks(content)) {
    assert.doesNotMatch(
      runBlock,
      /\$\{\{\s*(?:inputs|github\.event|github\.head_ref|github\.ref_name)\b/,
      `${relativePath}: pass untrusted/input expressions via env: instead of interpolating them directly inside run: blocks`
    );
  }
  // Ensure pnpm/action-setup does not duplicate packageManager version from root package.json
  const pnpmSetupBlock = content.match(
    /uses:\s*pnpm\/action-setup@v4\r?\n(?:\s+(?:with|id|name):.*\r?\n)*/
  );
  if (pnpmSetupBlock) {
    assert.doesNotMatch(
      pnpmSetupBlock[0],
      /^\s+version:/m,
      `${relativePath}: pnpm/action-setup@v4 must read packageManager from package.json without setting version:`
    );
  }
}

test(".github/workflows/ci.yml defines required triggers, caches, and all 5 verification gates", () => {
  const rel = ".github/workflows/ci.yml";
  const content = loadWorkflowText(rel);

  assertValidYamlIfPyYamlAvailable(rel);
  assertNoWorkflowSecurityOrShellPitfalls(rel, content);

  // Triggers & concurrency
  assert.match(content, /push:\s*\r?\n\s+branches:\s*\[?main\]?/);
  assert.match(content, /pull_request:\s*\r?\n\s+branches:\s*\[?main\]?/);
  assert.match(content, /concurrency:/);
  assert.match(content, /cancel-in-progress:\s*true/);

  // Runner & toolchains
  assert.match(content, /runs-on:\s*windows-latest/);
  assert.match(content, /uses:\s*pnpm\/action-setup@v4/);
  assert.match(content, /uses:\s*actions\/setup-node@v4/);
  assert.match(content, /node-version:\s*["']?22["']?/);
  assert.match(content, /uses:\s*dtolnay\/rust-toolchain@stable/);
  assert.match(content, /components:\s*clippy/);
  assert.match(content, /uses:\s*Swatinem\/rust-cache@v2/);
  assert.match(content, /workspaces:\s*["']?apps\/desktop\/src-tauri\s*->\s*target["']?/);

  // All 5 required gates
  assert.match(
    content,
    /node --test packages\/island-ui\/peek-policy\.test\.mjs apps\/web\/src\/lib\/feedback-validation\.test\.mjs apps\/web\/src\/lib\/release\.test\.mjs scripts\/verify-installer-assets\.test\.mjs scripts\/verify-release-version\.test\.mjs/
  );
  assert.match(content, /pnpm -r typecheck/);
  assert.match(content, /pnpm build:web/);
  assert.match(
    content,
    /cargo clippy --manifest-path apps\/desktop\/src-tauri\/Cargo\.toml --all-targets -- -D warnings/
  );
  assert.match(
    content,
    /cargo test --manifest-path apps\/desktop\/src-tauri\/Cargo\.toml/
  );
});

test(".github/workflows/release.yml defines tag/dispatch triggers, version guard, CI gates, signing hook, checksums, and draft release", () => {
  const rel = ".github/workflows/release.yml";
  const content = loadWorkflowText(rel);

  assertValidYamlIfPyYamlAvailable(rel);
  assertNoWorkflowSecurityOrShellPitfalls(rel, content);

  // Triggers & permissions
  assert.match(content, /tags:\s*\r?\n\s+-\s+["']v\[0-9\]\+\.\[0-9\]\+\.\[0-9\]\+\*["']/);
  assert.match(content, /workflow_dispatch:/);
  assert.match(content, /inputs:\s*\r?\n\s+version:/);
  assert.match(content, /permissions:\s*\r?\n\s+contents:\s*write/);

  // Extensible build-windows job targeting x86_64-pc-windows-msvc
  assert.match(content, /^\s{2}build-windows:/m);
  assert.match(content, /windows-latest/);
  assert.match(content, /x86_64-pc-windows-msvc/);

  // 1. Fail-fast version guard
  assert.match(content, /node scripts\/verify-release-version\.mjs/);
  assert.match(content, /INPUT_VERSION:\s*\$\{\{\s*inputs\.version\s*\}\}/);

  // 2. All 5 CI quality gates
  assert.match(
    content,
    /node --test packages\/island-ui\/peek-policy\.test\.mjs apps\/web\/src\/lib\/feedback-validation\.test\.mjs apps\/web\/src\/lib\/release\.test\.mjs scripts\/verify-installer-assets\.test\.mjs scripts\/verify-release-version\.test\.mjs/
  );
  assert.match(content, /pnpm -r typecheck/);
  assert.match(content, /pnpm build:web/);
  assert.match(
    content,
    /cargo clippy --manifest-path apps\/desktop\/src-tauri\/Cargo\.toml --all-targets -- -D warnings/
  );
  assert.match(
    content,
    /cargo test --manifest-path apps\/desktop\/src-tauri\/Cargo\.toml/
  );

  // 3. Desktop installer build
  assert.match(content, /pnpm build:desktop/);
  assert.match(content, /apps\/desktop\/src-tauri\/target\/release\/bundle/);

  // 4. Optional code-signing hook with cleanup in finally
  assert.match(content, /secrets\.WINDOWS_CERT_PFX_BASE64/);
  assert.match(content, /secrets\.WINDOWS_CERT_PASSWORD/);
  assert.match(content, /signtool\.exe/i);
  assert.match(content, /\bfinally\s*\{/);

  // 5. SHA256SUMS.txt generation via Get-FileHash -Algorithm SHA256
  assert.match(content, /Get-FileHash\b.*-Algorithm\s+SHA256/);
  assert.match(content, /SHA256SUMS\.txt/);

  // 6. Draft GitHub Release on tag push + workflow artifacts on workflow_dispatch
  assert.match(content, /startsWith\(github\.ref,\s*'refs\/tags\/v'\)/);
  assert.match(content, /gh release create\b.*--draft/);
  assert.match(content, /gh release upload\b.*--clobber/);
  assert.match(content, /SmartScreen/i);
  assert.match(content, /github\.event_name == 'workflow_dispatch'/);
  assert.match(content, /uses:\s*actions\/upload-artifact@v4/);
});
