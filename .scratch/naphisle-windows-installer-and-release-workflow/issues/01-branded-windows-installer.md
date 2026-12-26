Status: ready-for-agent
Blocked by: none

# 01 — Branded Windows Installer (NSIS Primary + MSI Secondary)

## Spec Reference
- `.scratch/naphisle-windows-installer-and-release-workflow/spec.md` (Section 1: Desktop Bundle Metadata & Branded Installer Assets; User Stories 1–6)
- Exploration notes: `C:\Users\NaphierNODE\.gemini\antigravity\brain\422cef02-7982-40ff-9292-d4fad9fb681a\scratch\installer-exploration.md`

## Scope
1. Generate clean monochrome 24-bit BMP installer artwork matching NaphIsle's minimal obsidian-and-paper display/notch visual identity:
   - `apps/desktop/src-tauri/icons/nsis-sidebar.bmp` (`164×314`, 24-bit RGB BMP, uncompressed)
   - `apps/desktop/src-tauri/icons/nsis-header.bmp` (`150×57`, 24-bit RGB BMP, uncompressed)
   - `apps/desktop/src-tauri/icons/wix-dialog.bmp` (`493×312`, 24-bit RGB BMP, uncompressed)
   - `apps/desktop/src-tauri/icons/wix-banner.bmp` (`493×58`, 24-bit RGB BMP, uncompressed)
   - Include a small deterministic verification test/script proving the BMP headers report exact dimensions and 24-bit uncompressed format.
2. Create `apps/desktop/src-tauri/nsis/hooks.nsh` implementing:
   - `NSIS_HOOK_PREINSTALL`: gracefully close any running `naphisle.exe` process before copying files (graceful `taskkill /IM naphisle.exe /T` then `/F` fallback, ignoring non-zero exit when not running) so upgrades never hit file-in-use locks.
   - `NSIS_HOOK_POSTUNINSTALL`: unconditionally delete `HKCU\Software\Microsoft\Windows\CurrentVersion\Run\NaphIsle`, and when NOT running silently (`IfSilent`), prompt a single default-No `MessageBox` (`MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2`) asking whether to also delete `%LOCALAPPDATA%\NaphIsle` (deleting it only on `IDYES`, preserving it on `IDNO` or silent `/S`).
3. Update `apps/desktop/src-tauri/tauri.conf.json`:
   - Keep `identifier` as `"dev.naphisle.desktop"`, `version` as `"1.0.0"`, `productName` as `"NaphIsle"`.
   - Set `bundle.publisher` (`"Naphier Awalie"`), `bundle.copyright` (`"Copyright © 2026 Naphier Awalie"`), `bundle.shortDescription`, `bundle.longDescription`, `bundle.category` (`"Utility"`), `bundle.licenseFile` (`"../../../LICENSE"`).
   - Set `bundle.windows.webviewInstallMode` to `{ "type": "downloadBootstrapper" }`.
   - Configure `bundle.windows.nsis` with `installMode: "currentUser"`, `compression: "lzma"`, `displayLanguageSelector: false`, `sidebarImage`, `headerImage`, `installerIcon: "icons/icon.ico"`, `installerHooks: "nsis/hooks.nsh"`, `license: "../../../LICENSE"` (per Tauri v2 schema).
   - Configure `bundle.windows.wix` with `bannerPath`, `dialogImagePath`, and `license` (if supported by Tauri v2 WiX bundler — verify exact schema and whether RTF is required).
4. Verify with `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml` and `pnpm build:desktop` (ensuring both `NaphIsle_1.0.0_x64-setup.exe` and `NaphIsle_1.0.0_x64_en-US.msi` build cleanly with zero Tauri/NSIS/WiX errors).

## Acceptance Criteria
- All 4 monochrome BMP assets exist at exact 24-bit uncompressed dimensions and render cleanly (no alpha corruption or inverted text).
- `hooks.nsh` contains valid NSIS macro definitions for pre-install process termination and post-uninstall registry cleanup + default-No data deletion prompt guarded by `IfSilent`.
- `tauri.conf.json` validates against Tauri v2 schema and preserves the existing production CSP.
- `pnpm build:desktop` succeeds and outputs both NSIS `.exe` and MSI `.msi`.
