import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

function loadText(relativePath) {
  const fullPath = path.join(repoRoot, relativePath);
  assert.ok(fs.existsSync(fullPath), `Missing file: ${relativePath}`);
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
  if (
    check.error ||
    (check.status !== 0 &&
      /ModuleNotFoundError: No module named 'yaml'/.test(check.stderr))
  ) {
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
      let minBodyIndent = Infinity;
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
        if (nextIndent < minBodyIndent) minBodyIndent = nextIndent;
        body.push(next);
        i = j;
      }
      const dedented = body.map((lineText) =>
        lineText.length >= minBodyIndent ? lineText.slice(minBodyIndent) : lineText
      );
      blocks.push(dedented.join("\n"));
    } else {
      blocks.push(rhs);
    }
  }
  return blocks;
}

function assertValidPowerShellAst(label, scriptText) {
  const shellCmd = process.platform === "win32" ? "powershell.exe" : "pwsh";
  const psDriver = [
    "$src = [Console]::In.ReadToEnd()",
    "$tokens = $null",
    "$errors = $null",
    "[void][System.Management.Automation.Language.Parser]::ParseInput($src, [ref]$tokens, [ref]$errors)",
    "if ($errors -and $errors.Count -gt 0) {",
    "  foreach ($e in $errors) { [Console]::Error.WriteLine($e.ToString()) }",
    "  exit 1",
    "}",
  ].join("\n");

  const res = spawnSync(shellCmd, ["-NoProfile", "-Command", psDriver], {
    input: scriptText,
    encoding: "utf8",
  });
  if (res.error && res.error.code === "ENOENT") {
    return;
  }
  assert.equal(
    res.status,
    0,
    `${label} failed PowerShell AST parse:\n${res.stderr || res.stdout}`
  );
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

  const runBlocks = extractRunBlocks(content);
  assert.ok(runBlocks.length > 0, `${relativePath}: expected at least one run: block`);
  runBlocks.forEach((runBlock, idx) => {
    assert.doesNotMatch(
      runBlock,
      /\$\{\{\s*(?:inputs|github\.event|github\.head_ref|github\.ref_name)\b/,
      `${relativePath}: pass untrusted/input expressions via env: instead of interpolating them directly inside run: blocks`
    );
    assertValidPowerShellAst(`${relativePath} run[${idx}]`, runBlock);
  });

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

test("root package.json defines shared test:node script covering all Node test suites", () => {
  const pkg = JSON.parse(loadText("package.json"));
  const testNode = pkg.scripts?.["test:node"];
  assert.equal(typeof testNode, "string", "package.json must define scripts.test:node");
  for (const suite of [
    "packages/island-ui/peek-policy.test.mjs",
    "apps/web/src/lib/feedback-validation.test.mjs",
    "apps/web/src/lib/release.test.mjs",
    "scripts/verify-installer-assets.test.mjs",
    "scripts/verify-release-version.test.mjs",
    "scripts/verify-workflows.test.mjs",
  ]) {
    assert.ok(
      testNode.includes(suite),
      `scripts.test:node must include ${suite}`
    );
  }
});

test(".github/workflows/ci.yml defines required triggers, caches, valid PowerShell, and all 5 gates", () => {
  const rel = ".github/workflows/ci.yml";
  const content = loadText(rel);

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
  assert.match(
    content,
    /workspaces:\s*["']?apps\/desktop\/src-tauri\s*->\s*target["']?/
  );

  // All 5 required gates using shared pnpm test:node
  assert.match(content, /\bpnpm test:node\b/);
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

test("scripts/sign-windows-artifact.ps1 parses cleanly and supports PFX and Azure signing with finally cleanup", () => {
  const rel = "scripts/sign-windows-artifact.ps1";
  const content = loadText(rel);

  assertValidPowerShellAst(rel, content);
  assert.match(content, /signtool\.exe/i);
  assert.match(content, /WINDOWS_CERT_PFX_BASE64/);
  assert.match(content, /WINDOWS_CERT_PASSWORD/);
  assert.match(content, /AZURE_TRUSTED_SIGNING_DLIB_PATH/);
  assert.match(content, /\bfinally\s*\{/);
});

test(".github/workflows/release.yml uses two-job matrix + draft release architecture with live-release protection", () => {
  const rel = ".github/workflows/release.yml";
  const content = loadText(rel);

  assertValidYamlIfPyYamlAvailable(rel);
  assertNoWorkflowSecurityOrShellPitfalls(rel, content);

  // Triggers & least-privilege permissions
  assert.match(
    content,
    /tags:\s*\r?\n\s+-\s+["']v\[0-9\]\+\.\[0-9\]\+\.\[0-9\]\+\*["']/
  );
  assert.match(content, /workflow_dispatch:/);
  assert.match(content, /inputs:\s*\r?\n\s+version:/);
  assert.match(content, /permissions:\s*\r?\n\s+contents:\s*read/);

  // Job 1: extensible build-windows matrix
  assert.match(content, /^\s{2}build-windows:/m);
  assert.match(content, /windows-latest/);
  assert.match(content, /x86_64-pc-windows-msvc/);
  assert.match(content, /node scripts\/verify-release-version\.mjs/);
  assert.match(content, /INPUT_VERSION:\s*\$\{\{\s*inputs\.version\s*\}\}/);
  assert.match(content, /\bpnpm test:node\b/);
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

  // Optional signing wired via Tauri bundle.windows.signCommand --config overlay
  assert.match(content, /signCommand/);
  assert.match(content, /scripts\/sign-windows-artifact\.ps1/);
  assert.match(content, /--config\s+\$env:SIGN_CONFIG_PATH/);
  assert.match(content, /pnpm build:desktop/);
  assert.match(content, /uses:\s*actions\/upload-artifact@v4/);

  // Job 2: publish-draft-release runs ONLY on tag push (never workflow_dispatch on tag)
  assert.match(content, /^\s{2}publish-draft-release:/m);
  assert.match(content, /needs:\s*build-windows/);
  assert.match(
    content,
    /if:\s*github\.event_name == 'push' && startsWith\(github\.ref,\s*'refs\/tags\/v'\)/
  );
  assert.match(content, /uses:\s*actions\/download-artifact@v4/);
  assert.match(content, /merge-multiple:\s*true/);
  assert.match(content, /Get-FileHash\b.*-Algorithm\s+SHA256/);
  assert.match(content, /SHA256SUMS\.txt/);

  // Refuses to overwrite or demote an already-published live release back to Draft
  assert.match(content, /TAURI_SIGNING_PRIVATE_KEY/);
  assert.match(content, /createUpdaterArtifacts/);
  assert.match(content, /latest\.json/);
  assert.match(content, /GH_REPO:\s*\$\{\{\s*github\.repository\s*\}\}/);
  assert.match(content, /gh release view \$tag --json isDraft/);
  assert.match(content, /if\s*\(-not\s+\$existing\.isDraft\)/);
  assert.match(content, /gh release create\b.*--draft/);
  assert.match(content, /gh release upload\b.*--clobber/);
  assert.match(content, /SmartScreen/i);
});
