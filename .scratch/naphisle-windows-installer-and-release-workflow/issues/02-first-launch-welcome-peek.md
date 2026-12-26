Status: ready-for-agent
Blocked by: none

# 02 — First-Launch Calm Closed-Pill Welcome Peek

## Spec Reference
- `.scratch/naphisle-windows-installer-and-release-workflow/spec.md` (Section 2: First-Launch Calm Welcome Peek; User Story 7; Testing Decisions)
- Exploration notes: `C:\Users\NaphierNODE\.gemini\antigravity\brain\422cef02-7982-40ff-9292-d4fad9fb681a\scratch\installer-exploration.md`

## Scope
1. Rust settings & upgrade safety (`apps/desktop/src-tauri/src/models.rs`, `apps/desktop/src-tauri/src/storage.rs`):
   - Add `pub has_completed_first_launch: bool` (`hasCompletedFirstLaunch` in JSON) to `NaphIsleSettings`.
   - Fresh install (no `settings.json` on disk and no existing user data, or `NaphIsleSettings::default()`): `has_completed_first_launch` is `false`.
   - Existing user upgrade (`settings.json` already exists on disk without `hasCompletedFirstLaunch` key): treat as `true` so existing users are never spammed with a welcome peek after upgrading.
   - Explicit `hasCompletedFirstLaunch: false` or `true` in JSON is respected verbatim.
   - Note: `reset_settings` should keep `has_completed_first_launch = true` (or only show on true first launch) — verify cleanly so resetting settings doesn't re-trigger first-install onboarding.
2. Shared TypeScript types & defaults (`packages/island-core/src/types.ts`, `packages/island-core/src/defaults.ts`):
   - Add `hasCompletedFirstLaunch: boolean` to `NaphIsleSettings` (default `true` in `DEFAULT_SETTINGS` for the web simulator so the website simulator stays clean and doesn't auto-pop a first-launch banner on load).
3. Pure policy & UI (`packages/island-ui/src/peek-policy.ts`, `packages/island-ui/src/IslandShell.tsx`):
   - Add a pure helper (e.g., `formatFirstLaunchWelcomeMessage(shortcut?: string)`) in `peek-policy.ts` returning `"NaphIsle is ready · Alt+Shift+N or hover"` (or the configured shortcut when enabled, or `"NaphIsle is ready · Hover to open"` if hotkey disabled).
   - In `IslandShell.tsx`, on mount in `adapter.mode === "desktop"` when `!settings.hasCompletedFirstLaunch`:
     - Show a single calm closed-pill welcome peek (`"NaphIsle is ready · Alt+Shift+N or hover"`) that auto-clears after ~5.5 seconds or immediately on hover/click/expand.
     - Persist `adapter.updateSettings({ hasCompletedFirstLaunch: true })` once triggered so it never repeats on subsequent launches.
     - Never show blocking modals, fullscreen tours, or multi-step setup wizards.
     - Maintain crisp fractional-DPI `transform: none` and 0% idle CPU invariants.
4. TDD tests:
   - Rust tests in `storage.rs` covering: (a) missing `settings.json` → `has_completed_first_launch == false`, (b) legacy `settings.json` missing the key → `has_completed_first_launch == true`, (c) explicit `false`/`true` round-trip, (d) `apply_patch` toggling it to `true`.
   - Node tests in `packages/island-ui/peek-policy.test.mjs` covering `formatFirstLaunchWelcomeMessage` and first-launch peek trigger conditions.

## Acceptance Criteria
- All Rust tests (`cargo test`), clippy (`-D warnings`), Node tests (`node --test`), and `pnpm -r typecheck` pass cleanly.
- Welcome peek only triggers once on a brand-new desktop install, never on upgraded existing `settings.json` or web simulator.
