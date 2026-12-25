Status: ready-for-agent

# NaphIsle v1.3 — Customizable Idle Pill Slots, Direct Slot Click Routing, Global Toggle Hotkey & Settings Overhaul

## Problem Statement

After shipping v1.2, two everyday polish gaps stood out in NaphIsle's resting desktop state and Settings window:

1. **Unbalanced empty space in the idle closed notch:** Whenever Weather was enabled in the closed pill and the closed clock was off (the previous default), the notch stretched to a wide resting width while rendering only the weather temperature on the far right—leaving ~70% of the left and center as empty black dead space. Users also had no way to choose what glanceable information appeared on each side at rest, nor could they click an idle indicator to jump directly into its matching widget.
2. **Incomplete and cramped NaphIsle Settings:** Several capabilities already built into the backend and settings schema—Focus Timer intervals, Zen ambient noise and screen-dimming opacity/tint, Ignored Privacy Apps, auto-hide re-hide grace delay, and Weather city selection—were hidden from the Settings UI. Meanwhile, Appearance & Edge was overcrowded with behavior toggles, used raw browser checkboxes, lacked a live preview of the closed idle pill, had no system-wide keyboard toggle shortcut, lacked Clear Pinned Files and Reset Settings to Defaults actions, and displayed a stale `v1.0.0` badge and placeholder `"N"` mark.

## Solution

NaphIsle v1.3 turns the idle closed pill into a balanced, customizable, zero-overhead surface and overhauls NaphIsle Settings into a complete control center:

1. **Customizable Left & Right Idle Slots with Smart Auto-Sizing:** Users can independently assign the Left and Right closed-pill slots from 8 options (`None`, `Clock`, `Date`, `Weather`, `Battery`, `Pinned Files`, `Unread Inbox`, and `CPU / RAM (live)`) or disable idle slots completely via one master toggle for a minimal blank notch. Default out-of-the-box pairing is **Left = Clock, Right = Weather** (automatically falling back to **Date + Clock** before a weather city is configured). Conditional slots hide cleanly when empty or unsupported (0 pinned files, 0 unread notifications, desktop PC with no battery, unset city), and the pill shrinks snugly—centering a single active slot or collapsing to a compact minimal bezel when blank. Active states (playing media, running Focus Timer, Privacy dots, Keep-Awake, Live HUDs, file drags) continue to take over automatically and yield back to idle slots when done.
2. **Direct Idle Slot Deep-Linking & Unified Time Format:** Clicking any idle slot jumps directly into its matching widget (`Clock` / `Date` → Clock, `Weather` → Weather, `Battery` / `CPU / RAM` → System Vitals, `Pinned Files` → Files, `Unread Inbox` → Inbox, with automatic fallback if a widget is disabled), while clicking neutral pill space opens the last active widget. A shared `Auto` / `12h` / `24h` time format applies consistently across the closed idle pill and the Clock widget.
3. **Zero-Idle-CPU Telemetry Guardrail:** Default idle configurations incur 0% background CPU polling. The `Battery` idle slot piggybacks on the existing power-status check with zero extra syscalls, while `CPU / RAM` activates a lightweight compact sampler (CPU times, RAM status, and battery only—skipping process enumeration and network octets) exclusively while selected as an active idle slot.
4. **Native Win32 Global Toggle Hotkey:** Adds a system-wide keyboard shortcut (default `Alt+Shift+N`) via native Windows `RegisterHotKey` with zero extra dependencies, allowing users to expand or collapse the island from any window—even while auto-hidden over maximized apps—complete with an On/Off toggle, live key recorder, and active/conflict status badge in Settings.
5. **Cohesive 8-Tab NaphIsle Settings Overhaul:** Splits Settings cleanly into `Appearance & Idle`, `Behavior & Hotkey`, `Widgets`, `Live HUDs & Weather`, `Clock`, `Focus Timer`, `Coding Agents`, and `Privacy & Data`. Replaces raw checkboxes with tactile switches, adds a live Idle Pill Preview card, exposes all existing Focus/Zen/Privacy-ignore/auto-hide-delay/Weather-search controls, adds Clear Pinned Files and 2-step Reset Settings to Defaults, replaces the sidebar mark with the minimal monochrome NaphIsle logo, and updates the version footer (`v1.2 · MIT` + GitHub link).
6. **Companion Website Simulator Parity:** The interactive landing-page simulator automatically inherits the balanced default idle pill, smart auto-sizing, and direct slot click deep-linking via the shared island shell.

## User Stories

1. As a Windows user launching NaphIsle for the first time with a weather city configured, I want the idle closed notch to display my local time on the left and live weather on the right, so that the notch looks balanced edge-to-edge with no empty dead space.
2. As a Windows user who has not set a weather city yet, I want the default idle notch to automatically pair today's short date on the left and local time on the right, so that the idle state still looks intentional until I configure weather.
3. As a Windows user who prefers a completely stealth blank notch at rest, I want a single `"Show idle slots on closed pill"` switch (or setting both slots to `None`) that shrinks the notch to a compact minimal bezel, so that nothing shows until I hover, click, or receive a live event.
4. As a Windows user who only wants one glanceable metric at rest (for example only Clock or only Weather), I want the closed pill to shrink snugly and center that single slot instead of stretching into empty space, so that single-slot setups look clean and symmetrical.
5. As a Windows user who checks notifications frequently, I want to assign `Unread Inbox` to an idle slot and click that badge directly to expand straight into the Inbox widget, so that I reach unread alerts in one click.
6. As a Windows user who stages files on the island, I want to assign `Pinned Files` to an idle slot so that a count badge appears only when files are held (hiding cleanly at 0) and clicking it opens the Files shelf directly.
7. As a Windows laptop user, I want to assign `Battery` to an idle slot so that my live charge percentage and charging state sit in the closed pill and clicking it opens System Vitals—while desktop PC users without a battery never see a broken placeholder.
8. As a Windows power user who wants live telemetry at a glance, I want an optional `CPU / RAM (live)` idle slot that wakes a lightweight sampler only while selected, so that I can monitor load without forcing idle CPU overhead on users who don't enable it.
9. As a Windows user who prefers 24-hour time (or 12-hour time regardless of Windows locale), I want an `Auto` / `12h` / `24h` time format control shared between the closed idle pill and the Clock widget, so that time displays consistently everywhere.
10. As a Windows user with music playing, a Focus Timer running, Privacy dots active, Keep-Awake enabled, or a Live HUD popping in, I want active states to override the idle slots seamlessly and restore my idle slots the moment the active event ends, so that live activity is never crowded or obscured.
11. As a Windows keyboard user working inside any maximized app, I want a configurable global toggle shortcut (default `Alt+Shift+N`, toggleable on/off) that pops out and expands or collapses NaphIsle immediately from anywhere, so that I don't have to reach for the mouse.
12. As a Windows user customizing my global shortcut in Settings, I want a live `"Click and press keys to record"` input with an `Active` / `Conflict` status badge and a one-click `Default` reset button, so that I immediately know whether my chosen shortcut registered cleanly or collided with Windows or another app.
13. As a Windows user configuring NaphIsle Settings, I want a live Idle Pill Preview card at the top of `Appearance & Idle` that updates instantly as I change slots, time format, shape (`Notch` / `Floating`), and background color, so that I can see the exact dimensions and look before closing Settings.
14. As a Windows user who triggers hover-to-reveal at the screen edge, I want an auto-hide grace delay slider (`150ms–3000ms`) in `Behavior & Hotkey`, so that the revealed pill doesn't vanish the millisecond my cursor slips off it.
15. As a Windows user configuring weather, I want to search for or auto-detect my city directly inside `Live HUDs & Weather` in Settings, so that I don't have to switch back to the island widget just to change locations.
16. As a Windows user running Pomodoro or Zen focus sessions, I want to edit Focus, Short Break, Long Break, session count, Zen duration, Quick Timer default minutes, Zen ambient noise (`Off` / `White` / `Pink` / `Brown`), and Zen dim opacity and tint color directly inside Settings → `Focus Timer`, so that every focus parameter is accessible.
17. As a Windows user running virtual cameras or audio utilities (such as OBS Studio or NVIDIA Broadcast), I want an `Ignored Camera & Mic Apps` list in Settings → `Privacy & Data`, so that always-on background tools don't keep privacy dots lit permanently.
18. As a Windows user cleaning up or starting fresh, I want a `Clear Pinned Files` button and a 2-step `Reset Settings to Defaults` button in Settings → `Privacy & Data`, so that I can clear held files or restore factory settings safely without accidental resets.
19. As an existing NaphIsle user upgrading from v1.0–v1.2, I want my existing saved settings file to deserialize cleanly with sensible defaults for `idlePill` and `globalHotkey` without losing my widget order, disabled widgets, world cities, or weather location.
20. As a visitor testing the NaphIsle marketing website, I want the interactive laptop simulator to reflect the same balanced idle notch and direct slot click-to-widget routing as the real Windows desktop app.

## Implementation Decisions

### Shared Settings Schema & Adapter Contract
- Extend the shared settings model in both TypeScript and Rust (with `serde(default)` backwards compatibility) with two nested sections:
  - `idlePill`: `{ enabled, leftSlot, rightSlot, timeFormat }` where slots accept `"none" | "clock" | "date" | "weather" | "battery" | "files" | "inbox" | "vitals"` and time format accepts `"auto" | "12h" | "24h"`. Default: `{ enabled: true, leftSlot: "clock", rightSlot: "weather", timeFormat: "auto" }`.
  - `globalHotkey`: `{ enabled, shortcut }` defaulting to `{ enabled: true, shortcut: "Alt+Shift+N" }`.
- Deep-merge `idlePill` and `globalHotkey` patches alongside `focus`, `liveHuds`, and `weather` in backend and mock `updateSettings` implementations so partial updates never wipe sibling keys.
- Add `resetSettings` and `getHotkeyStatus` to the shared adapter interface, desktop Tauri bridge, and mock simulator adapter, plus `toggle-expand-hotkey` and `hotkey-status` event channels.

### Pure Idle Pill Resolution, Sizing & Click Routing
- Encapsulate all closed-pill idle logic in a dedicated pure UI module providing slot resolution, smart width calculation, locale-safe time/date formatting, and slot-to-widget click routing.
- Enforce dynamic hiding rules inside slot resolution: `weather` requires a configured ready city and `weather.showInClosedPill`, `battery` requires a present battery with a percentage reading, `files` requires count > 0, and `inbox` requires unread count > 0.
- Apply the default balanced fallback (`Date` left + `Clock` right) strictly when `leftSlot === "clock"` and `rightSlot === "weather"` while weather is unconfigured/disabled, so explicit single-slot or blank user configurations shrink cleanly instead of injecting unrequested slots.
- Compute resting bounds on 4px-aligned widths: compact blank (`148px` floating / `152px` notch), snug single-slot centered (`152–220px`), and balanced pair (`204–284px`), accounting cleanly for active side indicators (Privacy dots, Keep-Awake icon, Coding Agent prompt dot).
- Wire per-slot button click handlers in the closed idle view that stop event propagation and expand directly into the resolved widget (falling back to the active widget if disabled), while keeping the outer pill click handler for neutral space and active HUDs.
- Sync `ClockWidget` 12H/24H toggling bidirectionally with `settings.idlePill.timeFormat`.

### Native Win32 Global Hotkey Worker
- Implement a dedicated native Windows hotkey manager module using Win32 `RegisterHotKey` / `UnregisterHotKey` and a background message-loop thread (`PeekMessageW` queue initialization before thread-ID handoff, `GetMessageW` event loop, and `PostThreadMessageW` reconfiguration with synchronous status reply).
- Validate shortcuts in a pure parser requiring at least one modifier (`Ctrl`, `Alt`, `Shift`, or `Win`) plus a single supported main key (alphanumeric, `F1–F24`, navigation, `Space`, punctuation) and register with `MOD_NOREPEAT`.
- On `WM_HOTKEY`, ensure the island window is visible and emit `naphisle:toggle-expand-hotkey`, which toggles `expanded` in the desktop shell (overriding auto-hide while expanded).
- Report live registration status (`enabled`, `shortcut`, `registered`, `error`) to Settings via both query command and live event on every configuration change or reset.

### Gated Zero-Idle-CPU Telemetry & Auto-Hide Grace Delay
- Add a compact vitals sampler method reading only system CPU times, memory status, and battery power status—skipping process snapshot iteration, icon extraction, and network octets.
- Run the compact vitals sampler on a 2.5s cadence **only** when full Vitals widget polling is inactive and the user explicitly selected `vitals` in an enabled idle slot.
- Piggyback idle `battery` slot updates onto the existing 2s Power HUD snapshot check (diff-gated, resetting when deselected) so battery idle display adds zero extra OS calls.
- Wire `settings.autoHideDelayMs` (clamped `150–5000ms`) into the 30ms hit-test loop as a cursor-leave grace timer before retracting a hover-revealed island, cancelling immediately if the cursor re-enters the pill or expands.

### Settings Window Architecture & UX
- Reorganize Settings into 8 icon-badged sidebar tabs (`Appearance & Idle`, `Behavior & Hotkey`, `Widgets`, `Live HUDs & Weather`, `Clock`, `Focus Timer`, `Coding Agents`, `Privacy & Data`), displaying the monochrome NaphIsle brand icon and `v1.2 · MIT` + external GitHub link.
- Standardize boolean controls on an accessible `role="switch"` tactile toggle component.
- Build an inline `IdlePillPreview` driven by the same pure slot-resolution and bounds functions used by the real island shell, giving instant visual feedback for slot choices, time format, shape, and background color.
- Add interactive shortcut recording (capturing modifier + key via `KeyboardEvent.code`, ignoring lone modifiers, `Escape` to cancel), inline Weather city search and IP auto-detect, full Focus/Zen numeric/noise/opacity/tint editors, Ignored Privacy Apps chip management, Clear Pinned Files, and 2-step Reset Settings to Defaults with transient toast confirmation.

## Testing Decisions

- Test external behavior at pure logic and serialization seams rather than brittle DOM snapshots or live OS shortcut state:
  - **Rust unit tests (`cargo test`):**
    - Hotkey shortcut parser: accepts default (`Alt+Shift+N`), case-insensitive and whitespace-padded combos (`ctrl + space`), and function keys (`Win+F12`); rejects missing modifiers (`N`), missing main keys (`Alt+Shift`), empty strings, and multi-key combos (`Ctrl+A+B`).
    - Legacy settings upgrade: verifies pre-v1.3 `settings.json` files deserialize cleanly with default `idlePill` (`enabled: true`, `clock` + `weather`, `auto`) and `globalHotkey` (`enabled: true`, `Alt+Shift+N`) while preserving disabled widgets and prior fields.
  - **TypeScript unit tests (`node:test`):**
    - `resolveIdlePillSlots` & `computeIdlePillBounds`: verifies default Clock+Weather pair, Date+Clock fallback before city configuration, master-off blank stealth shrink (`152px`), single-slot snug shrink when the opposite conditional slot is unavailable, and non-zero Files/Inbox badge visibility.
    - `resolveIdleSlotClickWidget`: verifies direct routing for every slot kind (`clock`/`date` → Clock, `weather` → Weather, `battery`/`vitals` → System Vitals, `files` → Files, `inbox` → Inbox) and disabled-widget fallback.
- **Verification gates:**
  - Strict Rust lint (`cargo clippy --all-targets -- -D warnings`), full Rust test suite, workspace-wide TypeScript typecheck across all 4 packages, `node:test` UI logic suite, desktop release binary build, and live browser verification of the balanced closed idle notch and weather slot click deep-link with zero console/network errors.

## Out of Scope

- Multi-slot (>2) or center-slot idle pill configurations (kept intentionally to balanced Left + Right slots so the closed notch stays calm and scannable).
- Multiple independent per-widget global hotkeys (e.g., separate shortcuts for Clipboard, Notes, or Focus Timer; deferred to a future shortcuts slice).
- Exporting/importing Settings JSON backups or cloud profile sync (NaphIsle remains strictly local-first).
- Replacing the Windows executable's `.ico` / taskbar icon bundle (scoped separately from the Settings sidebar logo).

## Further Notes

- All v1.3 changes are implemented and verified in the current workspace: **41/41** Rust unit tests passing, **0** strict clippy warnings, **4/4** workspace TypeScript typechecks green, **7/7** `node:test` UI logic tests passing, clean desktop release `naphisle.exe` build, and verified live on both the desktop executable (real `15` unread + `31°` balanced notch with direct Inbox deep-link) and the companion web simulator (`http://localhost:3000/`).
