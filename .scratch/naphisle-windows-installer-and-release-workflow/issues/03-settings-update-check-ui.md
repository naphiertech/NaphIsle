Status: ready-for-agent
Blocked by: none

# 03 — On-Demand Update Check UI in Settings & Adapter Wiring

## Spec Reference
- `.scratch/naphisle-windows-installer-and-release-workflow/spec.md` (Section 3: On-Demand Update Check — Zero Idle Network; User Story 8)
- Exploration notes: `C:\Users\NaphierNODE\.gemini\antigravity\brain\422cef02-7982-40ff-9292-d4fad9fb681a\scratch\installer-exploration.md`

## Scope
Note: The Rust `updater.rs` semver comparator, `check_for_updates` Tauri command, tray menu `"Check for Updates..."` action, and `/privacy` Section 2 disclosure are ALREADY implemented in `main`. This ticket completes the remaining Settings UI, adapter contract, and verification coverage:

1. Rust (`apps/desktop/src-tauri/src/lib.rs`, `apps/desktop/src-tauri/src/updater.rs`):
   - Add a lightweight `get_app_version` Tauri command returning `env!("CARGO_PKG_VERSION").to_string()` (registered in `invoke_handler!`), so Settings can display the exact installed version dynamically without hardcoding.
   - Audit `updater.rs` and the tray `"Check for Updates..."` handler against Spec Section 3 (strictly user-initiated, proper `User-Agent` header check, clean inline error/up-to-date/update-available responses, safe GitHub URL allowlist). Add any missing edge-case unit tests in `updater.rs`.
2. Shared core (`packages/island-core/src/types.ts`, `packages/island-core/src/adapter.ts`, `packages/island-core/src/mock-adapter.ts`):
   - Add `UpdateCheckResult` interface (`status: "up-to-date" | "update-available" | "error"`, `currentVersion: string`, `latestVersion: string | null`, `releaseUrl: string | null`, `error: string | null`).
   - Add optional `getAppVersion?(): Promise<string>`, `checkForUpdates?(): Promise<UpdateCheckResult>`, and `openExternalUrl?(url: string): Promise<void>` methods to `IslandBackendAdapter`.
   - Implement them in `apps/desktop/src/tauri-adapter.ts` (`invoke("get_app_version")`, `invoke("check_for_updates")`, `invoke("open_external_url", { url })`) and cleanly stub in `MockIslandAdapter`.
3. Desktop Settings UI (`apps/desktop/src/settings/SettingsApp.tsx`):
   - Add an understated **Updates & Version** card in the `Privacy & Local Data` section showing:
     - Current installed version loaded from `adapter.getAppVersion?.()` (only rendered once resolved, no stale hardcoded version string).
     - Manual **Check for Updates** button with disabled/loading state while checking.
     - Inline result state:
       - `up-to-date`: calm green confirmation (`Up to date (vX.Y.Z)`).
       - `update-available`: clear notice (`NaphIsle vX.Y.Z is available`) + 1-click **Open Download** button invoking `openExternalUrl(result.releaseUrl)`.
       - `error`: friendly inline error message + retry button.
     - Explicit reassurance caption: *"Zero background polling — only contacts GitHub Releases when you click."*
   - Zero automatic update checks on mount or timers.

## Acceptance Criteria
- `cargo clippy --all-targets -- -D warnings`, `cargo test`, `pnpm -r typecheck`, and `pnpm --filter @naphisle/desktop build` pass cleanly.
- Clicking **Check for Updates** in Settings triggers `check_for_updates` on demand and handles all 3 response states cleanly without background requests.
