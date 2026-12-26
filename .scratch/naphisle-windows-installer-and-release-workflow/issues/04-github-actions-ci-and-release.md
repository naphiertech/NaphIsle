Status: ready-for-agent
Blocked by: 01, 05

# 04 — GitHub Actions CI & Release Workflows

## Spec Reference
- `.scratch/naphisle-windows-installer-and-release-workflow/spec.md` (Section 4: GitHub Actions CI & Release Workflows; User Story 10; Testing Decisions)
- Exploration notes: `C:\Users\NaphierNODE\.gemini\antigravity\brain\422cef02-7982-40ff-9292-d4fad9fb681a\scratch\installer-exploration.md`

## Scope
1. Testable version consistency guard (`scripts/verify-release-version.mjs` + `scripts/verify-release-version.test.mjs`):
   - Pure Node ESM module + CLI that validates an expected version (stripping optional leading `v`, rejecting invalid semver) matches:
     - `apps/desktop/src-tauri/tauri.conf.json` (`version`)
     - `apps/desktop/src-tauri/Cargo.toml` (`[package] version`)
     - root `package.json` (`version`)
   - Exits non-zero with a clear diff table naming every mismatched file on any discrepancy; exits `0` when all match.
   - Unit tests in `scripts/verify-release-version.test.mjs` covering exact match, leading `v`, pre-release tag, mismatch in each manifest, and invalid semver tag.
2. Continuous Integration workflow (`.github/workflows/ci.yml`):
   - Triggers: `push` to `main`, `pull_request` targeting `main`.
   - Concurrency group (`ci-${{ github.ref }}`) with `cancel-in-progress: true`.
   - Runner: `windows-latest`, Node 22 + `pnpm` cache (reading `packageManager` from root `package.json`), Rust stable toolchain (`dtolnay/rust-toolchain@stable` with `clippy` component) + `Swatinem/rust-cache@v2` (`workspaces: apps/desktop/src-tauri -> target`).
   - Required gates:
     1. `node --test packages/island-ui/peek-policy.test.mjs apps/web/src/lib/feedback-validation.test.mjs apps/web/src/lib/release.test.mjs scripts/verify-release-version.test.mjs`
     2. `pnpm -r typecheck`
     3. `pnpm build:web`
     4. `cargo clippy --manifest-path apps/desktop/src-tauri/Cargo.toml --all-targets -- -D warnings`
     5. `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml`
3. Release Packaging workflow (`.github/workflows/release.yml`):
   - Triggers: `push` tags matching `v[0-9]+.[0-9]+.[0-9]+*` and `workflow_dispatch` (with optional `version` string input for dry-run builds).
   - Permissions: `contents: write`.
   - Structured as a `build-windows` job (`windows-latest`, `x86_64-pc-windows-msvc`, cleanly extensible for a future ARM64 matrix row):
     1. Fail-fast version consistency guard via `node scripts/verify-release-version.mjs <version>`.
     2. Full CI quality gate (Node tests, `pnpm -r typecheck`, `pnpm build:web`, `cargo clippy -D warnings`, `cargo test`).
     3. Desktop bundle build via `pnpm build:desktop`.
     4. Optional code-signing hook: inspects optional secrets (`WINDOWS_CERT_PFX_BASE64` + `WINDOWS_CERT_PASSWORD`, or Azure Trusted Signing vars); when absent, logs a clear notice and continues unsigned; when present, signs produced `.exe` and `.msi` bundles cleanly with `signtool.exe`.
     5. Checksum generation: PowerShell `Get-FileHash -Algorithm SHA256` writing standard `<hash>  <filename>` lines into `SHA256SUMS.txt` for every produced `.exe` and `.msi` installer.
     6. On tag push (`startsWith(github.ref, 'refs/tags/v')`): creates or updates a **Draft** GitHub Release (`gh release create --draft` or idempotent update) with structured release notes (highlights, install instructions, SmartScreen verification note when unsigned, and embedded SHA-256 table) and uploads `.exe`, `.msi`, and `SHA256SUMS.txt`. On `workflow_dispatch`: uploads installers + `SHA256SUMS.txt` as workflow artifacts without creating a GitHub Release.

## Acceptance Criteria
- `node --test scripts/verify-release-version.test.mjs` passes and `node scripts/verify-release-version.mjs v1.0.0` succeeds against the repo.
- Both workflow YAML files parse cleanly with zero syntax issues and use valid PowerShell syntax on `windows-latest`.
