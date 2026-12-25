Status: ready-for-agent

# NaphIsle — Windows Installer Experience, On-Demand Update Check, CI/Release Workflows & v1.0.0 Website Cutover

## Problem Statement

NaphIsle's desktop utility and companion marketing website are feature-complete and production-hardened, but three final distribution gaps prevent ordinary Windows users from installing and staying up to date without compiling from source:

1. **No branded Windows installer configuration:** The Tauri desktop bundle currently declares bare `nsis` and `msi` targets with no publisher metadata, no license agreement screen, no branded monochrome wizard artwork, no explicit per-user zero-UAC install mode, no WebView2 bootstrapper policy, and no graceful upgrade/uninstall hooks for running processes, startup entries, or local user data.
2. **No automated CI or release pipeline:** The repository has no GitHub Actions workflows to gate pull requests and pushes to `main`, verify version consistency against release tags, build reproducible Windows installers, generate `SHA256SUMS.txt` checksums, or assemble Draft GitHub Releases.
3. **No post-install update check or live download cutover:** Installed copies have no way to check whether a newer release exists on demand without violating NaphIsle's strict zero-background-network invariant, first-time installers lack a calm welcome cue, and `/download` + `/whats-new` still show pre-installer *"Coming Soon"* copy.

## Solution

This specification defines the complete end-to-end installer, update-check, CI/release automation, and `v1.0.0` website launch pipeline across four cohesive tracks:

1. **Branded Windows Installer Experience (NSIS Primary + MSI Secondary):** Configures Tauri v2 Windows bundling for native Windows x64 (`x86_64-pc-windows-msvc`) producing a branded monochrome NSIS setup executable (`NaphIsle_<ver>_x64-setup.exe`) as the primary consumer installer alongside a WiX MSI package (`NaphIsle_<ver>_x64_en-US.msi`) for power users and IT deployments. Includes a custom monochrome Welcome sidebar (`164×314`), monochrome header banner (`150×57`), the root **NaphIsle Source-Available Personal Use License** agreement screen, zero-UAC `currentUser` install scope, `downloadBootstrapper` WebView2 handling, automatic closing of running instances on upgrade, safe uninstall cleanup (removing startup registry entry and shortcuts while preserving `%LOCALAPPDATA%\NaphIsle` unless explicitly confirmed by the user), and a calm one-time first-launch closed-pill welcome peek.
2. **Zero-Background On-Demand Update Check:** Adds a strictly user-initiated **Check for Updates** action in both the Windows system tray and NaphIsle Settings that queries the public GitHub Releases API (`releases/latest`) only when clicked, compares semantic versions cleanly, reports whether the user is up to date or a newer installer is available, and opens the official download/release URL—preserving 0% idle network traffic and updating `/privacy` to disclose this optional user-triggered request transparently.
3. **Automated GitHub Actions CI & Release Workflows:** Introduces two dedicated workflows:
   - **Continuous Integration (`ci.yml`)** running on every push to `main` and pull request: executes all Node unit tests, workspace TypeScript typechecks, production Next.js web build, strict Rust clippy (`-D warnings`), and full Rust test suite on `windows-latest`.
   - **Release Packaging (`release.yml`)** triggered on semantic version tags (`v*.*.*`) or manual `workflow_dispatch`: enforces a fail-fast tag-to-app version consistency check, runs the full CI verification gate, builds Windows x64 NSIS and MSI bundles (with a clean optional code-signing hook ready for future Azure Trusted Signing / OV certificate secrets), computes `SHA256SUMS.txt`, and publishes a **Draft GitHub Release** with attached installers and formatted release notes for final human review before publishing.
4. **Website `v1.0.0` Launch Cutover:** Transitions `/download` from *"Coming Soon"* to live direct `releases/latest/download/...` buttons (NSIS `.exe` primary, MSI `.msi` secondary, `SHA256SUMS.txt` verification command, transparent unsigned SmartScreen guidance, and source-build fallback) and promotes `/whats-new` to official semantic versioning starting at `v1.0.0`.

## User Stories

1. As a Windows user running the NaphIsle `.exe` installer, I want a clean, monochrome 5-screen wizard (Welcome with branded sidebar art → License Agreement → Install Location & Shortcuts → Installing Progress → Finish with *Launch NaphIsle* checked), so that installation feels as polished and intentional as the island itself.
2. As a Windows user without administrator privileges (or who dislikes unnecessary UAC popups), I want the primary NSIS installer to default to per-user (`currentUser`) installation, so that I can install and upgrade NaphIsle without an admin elevation prompt.
3. As a Windows 10 or 11 user installing NaphIsle, I want the installer to stay small by reusing the built-in Microsoft Edge WebView2 runtime on Windows 11 and automatically downloading the official WebView2 bootstrapper only if missing on older Windows 10 systems.
4. As a prospective user reviewing terms during setup, I want the installer's License Agreement step to display the **NaphIsle Source-Available Personal Use License** directly from the repository license file, so that free personal use and no-rehosting/no-redistribution rules are clear upfront.
5. As an existing NaphIsle user installing a newer version, I want the installer to gracefully close any running NaphIsle process before replacing binaries, so that upgrades complete cleanly on the first try without file-in-use errors.
6. As a user uninstalling NaphIsle, I want the uninstaller to always remove the Start Menu / Desktop shortcuts and the Windows `Start with Windows` registry entry, while asking via a default-No prompt whether to also delete my local `%LOCALAPPDATA%\NaphIsle` notes, clipboard history, and settings (and preserving local data during silent `/S` uninstalls), so that I never lose personal notes by accident.
7. As a first-time user clicking *Finish* in the installer, I want NaphIsle to launch quietly onto the top edge of my screen with a brief, non-intrusive one-time closed-pill welcome peek (`"NaphIsle is ready · Alt+Shift+N or hover"`) rather than a multi-step modal wizard, so that I can immediately use my desktop.
8. As a Windows user who wants to stay current without background telemetry, I want an on-demand **Check for Updates** button in the system tray and Settings that only contacts GitHub when I explicitly click it, tells me clearly if I am on the latest version or if an update is available, and lets me open the official installer download in one click.
9. As a security-conscious user downloading an unsigned `v1.0.0` Windows installer, I want a published `SHA256SUMS.txt` file alongside the installers plus clear, honest Windows SmartScreen guidance (*More info → Run anyway*) and PowerShell hash verification steps on `/download`, so that I can verify installer integrity before running it.
10. As the maintainer of NaphIsle, I want every push and pull request checked automatically by `ci.yml` on Windows, and I want pushing a tag like `v1.0.0` to validate matching versions across manifests, build NSIS + MSI installers, generate `SHA256SUMS.txt`, and create a **Draft GitHub Release** automatically so I can inspect artifacts before clicking Publish.
11. As a visitor on `naphisle.naphierawalie.tech` after `v1.0.0` ships, I want `/download` to provide working direct installer links and `/whats-new` to begin official semantic version history at `v1.0.0`.

## Implementation Decisions

### 1. Desktop Bundle Metadata & Branded Installer Assets
- Populate complete Windows bundle metadata in the Tauri configuration: `publisher` (`Naphier Awalie`), `copyright` (`Copyright © 2026 Naphier Awalie`), `shortDescription`, `longDescription`, `licenseFile` pointing to the root `LICENSE`, and `category` (`Utility`).
- Keep `identifier` stable (`dev.naphisle.desktop`) so existing user settings, SQLite storage, and Windows registry keys remain continuous across upgrades.
- Configure `bundle.windows` with:
  - `webviewInstallMode`: `downloadBootstrapper` (small installer, zero redundancy on Windows 11, automatic bootstrap on older Windows 10).
  - `nsis`:
    - `installMode`: `currentUser` (zero UAC admin prompt).
    - `compression`: `lzma` (smallest download footprint).
    - `displayLanguageSelector`: `false` (clean English-first flow without extra language picker friction).
    - Custom monochrome BMP branding assets generated cleanly from NaphIsle's minimal display-and-island design system:
      - `sidebarImage`: `164×314` 24-bit BMP (subtle monochrome architectural composition with notch silhouette and dark obsidian surface accents).
      - `headerImage`: `150×57` 24-bit BMP (clean monochrome wordmark & minimal notch mark on crisp paper background).
      - `installerIcon`: existing multi-size monochrome `icon.ico`.
    - Custom NSIS lifecycle hooks:
      - Pre-install / upgrade hook: gracefully terminates any running `naphisle.exe` process before file copy so upgrades never hit file locks.
      - Post-uninstall hook: removes `HKCU\Software\Microsoft\Windows\CurrentVersion\Run\NaphIsle` unconditionally; if not running silently (`/S`), displays a single Yes/No confirmation (defaulting to **No**) asking whether to also delete `%LOCALAPPDATA%\NaphIsle`.
  - `wix` (MSI secondary bundle): wire root `LICENSE` (RTF conversion or clean license reference) and matching monochrome banner/dialog images so power users choosing `.msi` also get consistent branding.

### 2. First-Launch Calm Welcome Peek
- Persist a lightweight boolean flag (e.g., `hasCompletedFirstLaunch` defaulting to `false`, automatically treated as `true` for existing users who already have saved settings or notes) in local settings storage.
- On true first launch after installation, anchor the island normally and trigger a single calm closed-pill peek (`"NaphIsle is ready · Alt+Shift+N or hover"`) that clears automatically after a few seconds or on hover/click, then marks `hasCompletedFirstLaunch = true` so it never repeats.
- Avoid blocking modal dialogs, fullscreen tours, or multi-step setup wizards.

### 3. On-Demand Update Check (Zero Idle Network)
- Add a pure Rust semantic version comparator (major.minor.patch comparison handling optional leading `v` and ignoring pre-release suffixes cleanly) plus an on-demand WinHTTP GET call to `https://api.github.com/repos/naphiertech/NaphIsle/releases/latest` (with proper `User-Agent: NaphIsle/<version>` header and short timeout).
- Expose a Tauri command `check_for_updates` returning a structured result (`up_to_date`, `update_available` with latest version tag, release notes summary, and release/download URL, or user-friendly `error` when offline/rate-limited).
- Wire **Check for Updates...** into:
  - The Windows system tray menu (above `Settings...` / `Quit NaphIsle`), triggering the check and surfacing the outcome cleanly without nagging.
  - NaphIsle Settings (in the about/footer or `Behavior & Hotkey` / `Privacy & Data` area) showing the current installed version, a manual **Check for Updates** button, inline status result, and a 1-click button to open the official release download.
- Never schedule automatic background update polling on startup or timers—strictly user-initiated.
- Update `/privacy` Section 2 (*Desktop app — optional keyless network requests*) to document the on-demand GitHub Releases check alongside Weather and Synced Lyrics.

### 4. GitHub Actions CI & Release Workflows
- **Continuous Integration (`.github/workflows/ci.yml`):**
  - Triggers: `push` to `main` and `pull_request` targeting `main`.
  - Concurrency group cancelling superseded runs on the same ref.
  - Runner: `windows-latest` with Rust stable toolchain, `pnpm` cache, and Rust Cargo cache.
  - Gates (all required to pass):
    1. `node --test packages/island-ui/peek-policy.test.mjs apps/web/src/lib/feedback-validation.test.mjs`
    2. `pnpm -r typecheck`
    3. `pnpm build:web`
    4. `cargo clippy --manifest-path apps/desktop/src-tauri/Cargo.toml --all-targets -- -D warnings`
    5. `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml`
- **Release Packaging (`.github/workflows/release.yml`):**
  - Triggers: `push` tags matching `v[0-9]+.[0-9]+.[0-9]+*` and manual `workflow_dispatch` (with optional version input for dry-run builds).
  - Permissions: `contents: write` (to create/upload to Draft GitHub Releases).
  - Architecture target: native Windows x64 (`x86_64-pc-windows-msvc`), structured cleanly as a build job so native Windows ARM64 (`windows-11-arm`) can be added later as a single matrix row.
  - Pipeline stages:
    1. **Fail-fast Version Guard:** Extract tag version (`X.Y.Z` without leading `v`) and verify exact match against `apps/desktop/src-tauri/tauri.conf.json`, `apps/desktop/src-tauri/Cargo.toml`, and root `package.json`; fail immediately with a clear message on any mismatch.
    2. **Full CI Quality Gate:** Execute the exact same unit tests, typechecks, web build, clippy, and Rust tests before packaging.
    3. **Desktop Bundle Build:** Run `pnpm build:desktop` (`tauri build` producing NSIS `.exe` and MSI `.msi`).
    4. **Optional Code Signing Hook:** Check for optional signing secrets (e.g., Azure Trusted Signing or Authenticode PFX certificate env vars). When absent (default for `v1.0.0`), skip cleanly and emit a clear notice; when configured later, sign the executable and installers automatically without rewriting the workflow.
    5. **Checksum Generation:** Compute SHA-256 hashes for every produced `.exe` and `.msi` artifact into `SHA256SUMS.txt` using PowerShell `Get-FileHash`.
    6. **Draft GitHub Release Creation:** Create (or update) a **Draft** release for the tag with structured release notes (highlights, install instructions, SmartScreen verification note when unsigned, and SHA-256 table) and upload `NaphIsle_<ver>_x64-setup.exe`, `NaphIsle_<ver>_x64_en-US.msi`, and `SHA256SUMS.txt`.

### 5. Website `v1.0.0` Cutover (Post-Release Publishing)
- Wait until the `v1.0.0` Draft GitHub Release is reviewed and published before flipping `/download` and `/whats-new` live copy (or gate behind an explicit release version constant in `apps/web/src/lib/site.ts` so the cutover is a clean, atomic flip):
  - **`/download`:**
    - Primary CTA downloads `https://github.com/naphiertech/NaphIsle/releases/latest/download/NaphIsle_<ver>_x64-setup.exe` (or versioned asset URL matching the release constant) with secondary links to the `.msi` installer and `SHA256SUMS.txt`.
    - Add a compact, trustworthy **Verify download & Windows SmartScreen** disclosure card showing the 1-line PowerShell `Get-FileHash` command and explaining why unsigned community releases show *"More info → Run anyway"*.
    - Keep the **Compile Locally from Source** card right beside it for auditors and contributors.
  - **`/whats-new`:** Replace `"First Release · Coming Soon"` with the official **`v1.0.0`** release card and direct link to the GitHub Release page.

## Testing Decisions

Verify every external contract and failure mode across build, installer, update logic, and CI:

- **Rust Unit Tests (`cargo test`):**
  - Semantic version comparison (`1.0.0` vs `1.0.1`, `1.0.0` vs `1.1.0`, `1.0.0` vs `2.0.0`, leading `v` stripping, equal versions returning `up_to_date`, malformed tag strings handled gracefully without panicking).
  - First-launch flag upgrade behavior: fresh settings default `has_completed_first_launch` appropriately while legacy `settings.json` upgrades do not spam existing users.
- **Local Windows Installer End-to-End Verification (on developer PC before tagging `v1.0.0`):**
  - Run `pnpm build:desktop` locally and confirm `NaphIsle_1.0.0_x64-setup.exe` and `NaphIsle_1.0.0_x64_en-US.msi` build cleanly with zero Tauri/NSIS/WiX errors.
  - Execute the NSIS `.exe` installer and visually inspect all 5 wizard screens (monochrome sidebar, `LICENSE` text rendering, zero-UAC per-user install, header progress screen, Finish + Launch).
  - Verify first-launch welcome peek appears once and does not reappear on second launch.
  - Re-run the installer while NaphIsle is running and verify the running instance closes cleanly and upgrades without file locks.
  - Run the uninstaller interactively and verify: (a) startup registry entry and shortcuts are removed, (b) choosing **No** preserves `%LOCALAPPDATA%\NaphIsle`, and (c) choosing **Yes** deletes `%LOCALAPPDATA%\NaphIsle` cleanly.
- **Workflow & Version-Guard Verification:**
  - Verify `ci.yml` runs green on `main` and PRs.
  - Verify `release.yml` fails fast if tag version mismatches `tauri.conf.json` / `Cargo.toml`, and succeeds on matching `v1.0.0` tag by producing a Draft GitHub Release containing `.exe`, `.msi`, and accurate `SHA256SUMS.txt` hashes.
- **Website Verification (after cutover):**
  - Verify `pnpm -r typecheck`, `node --test`, and `pnpm build:web` pass, and confirm `/download` links resolve to the published `v1.0.0` release assets with zero broken links.

## Out of Scope

- Paid Windows Authenticode EV/OV certificate or Azure Trusted Signing procurement (handled via the optional signing hook in `release.yml` once the author chooses to add signing secrets).
- Full in-app silent auto-updating via `tauri-plugin-updater` and Ed25519 `.sig` keypairs (deferred to a future milestone after `v1.0.0` installers are live and stable).
- Native Windows ARM64 CI build runner (`aarch64-pc-windows-msvc` — Windows 11 ARM64 runs the x64 build cleanly via Prism emulation for `v1.0.0`, with native ARM64 deferred to a follow-up CI matrix row).
- Microsoft Store / Winget / Chocolatey / Scoop package repository submissions (can follow cleanly once the `v1.0.0` GitHub Release URLs and `SHA256SUMS.txt` are live).
- Sparse MSIX packaging for unpackaged Windows Action Center `UserNotificationListener` registration (tracked separately from the standard NSIS/MSI installer track).

## Further Notes

- No production code, workflows, or website copy were modified as part of authoring this spec; implementation should proceed in order:
  1. Branded NSIS/MSI installer config + monochrome BMP assets + lifecycle hooks + local installer smoke test.
  2. First-launch welcome peek + on-demand *Check for Updates* (Tray + Settings + `/privacy` update).
  3. `.github/workflows/ci.yml` and `.github/workflows/release.yml` + dry-run verification.
  4. Tag `v1.0.0`, review and publish the Draft GitHub Release, and apply the `/download` + `/whats-new` website cutover.
