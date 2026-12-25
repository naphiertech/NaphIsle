Status: ready-for-agent

# NaphIsle — Directional Liquid Section Motion, Live-Synced System Tray, Desktop Brand Icons & Source-Available Licensing

## Problem Statement

Following the customizable idle pill and Settings overhaul, four polish and product-readiness gaps remained before cutting the first official Windows installer:

1. **Flat, directionless section switching:** Moving between widgets on the expanded island used an imperceptible fixed 4px upward nudge regardless of travel direction, lacked viewport clipping, morphed per-dot CSS `width`/`height` on the vertical rail (triggering layout thrash with no sense of travel), hard-snapped the Clock hero readout when clicking world cities, and hard-cut between Settings tabs.
2. **Minimal system tray utility & mismatched icon:** Right-clicking the Windows system tray icon exposed only three actions (`Show / Hide Island`, `Settings`, `Quit NaphIsle`), left-clicking the tray icon did nothing, and the tray/taskbar/executable icons still displayed the legacy geometric `"N"` placeholder instead of the minimal monochrome display-and-island logo.
3. **Premature scattered version numbers:** The homepage, download page, changelog, and Settings displayed mismatched version badges (`v1.0.0`, `v1.1.0`, `v1.3`) even though no official Windows installer release had been published yet.
4. **Unprotected redistribution terms:** Labeling the repository MIT allowed third parties to clone, rebrand, mirror, or re-host the desktop app and companion website verbatim without permission.

## Solution

This milestone addresses all four areas cleanly across the shared island UI, desktop Rust backend, desktop Settings window, companion website, and repository root:

1. **Directional Liquid Section Transitions & Gliding Rail Capsule:** Upgrades widget switching to a direction-aware, clipped vertical slide (`±18px` critically damped liquid spring for mouse wheel and dot clicks, snappy `±8px` 90ms micro-slide for high-frequency keyboard arrows) with a 120ms wheel-scroll cadence guard, mid-flight interruptibility, and a single GPU-composited gliding active capsule on the vertical dot rail. Extends matching directional crossfades and gliding active indicators to Clock world-city switching and NaphIsle Settings sidebar/panel navigation, while preserving `transform: none` layer demotion at rest for 1:1 fractional-DPI sharpness and respecting system reduced-motion preferences.
2. **Expanded Live-Synced System Tray & Left-Click Toggle:** Expands the native Windows system tray menu with separator-grouped actions (`Expand / Collapse Island`, `Show / Hide Island`, live-synced checkmark toggles for `Keep Awake`, `Pause Clipboard History`, and `Start with Windows`, a `Position & Shape` submenu for `Notch` / `Floating Pill` and all 4 screen edges, `Re-anchor Island`, `Open Data Folder`, `Settings...`, and `Quit NaphIsle`) and maps single left-click on the tray icon to expand/collapse the island.
3. **Unified Minimal Monochrome Desktop Icons:** Regenerates multi-size Windows executable and tray icons (16px through 256px) using 4x-supersampled anti-aliased squircle rendering from the minimal monochrome NaphIsle logo so the system tray, taskbar, Settings window, and website share one cohesive mark.
4. **Source-Available Personal Use License & Clean Pre-Installer Copy:** Replaces MIT/open-source labels across the repository, desktop Settings, and companion website with the **NaphIsle Source-Available Personal Use License** (free personal use, full code auditability, local personal builds, and community PRs allowed; copying/re-hosting, binary mirroring/redistribution, rebranding, and commercial distribution prohibited without written permission), removes premature version numbers everywhere, and consolidates the changelog into a single honest `"First Release · Coming Soon"` summary until the first Windows installer ships.

## User Stories

1. As a Windows user scrolling the mouse wheel down over the expanded island, I want the current widget to slide smoothly upward and fade out while the next widget glides in from below, so that transitions match the vertical dot rail spatially.
2. As a Windows user scrolling the mouse wheel up over the expanded island, I want the slide direction to reverse immediately (exiting downward, entering from above), so that navigation feels physically consistent.
3. As a Windows user scrolling rapidly or flicking a precision trackpad across multiple widgets, I want transitions to interrupt cleanly mid-flight without queuing lag and without blasting past 5 widgets in one flick, so that landing on a target widget feels controlled and effortless.
4. As a Windows user wrapping from the last widget back to the first (or first to last) via scroll wheel or arrow keys, I want the slide direction to stay consistent with my scroll/arrow direction rather than snapping backwards, so that wrap-around feels continuous.
5. As a Windows user clicking any dot on the right vertical rail, I want the white active capsule to glide smoothly along the rail to my selection and inactive dots to respond subtly on hover, so that targeting any of the 12 widgets feels tactile and clear.
6. As a Windows user cycling widgets with keyboard arrows (`↑/↓`, `←/→`), I want section switches to remain directional yet ultra-snappy (~90ms), so that high-frequency keyboard navigation never feels delayed.
7. As a Windows user clicking between world cities (`Manila`, `London`, `New York`, `Tokyo`) inside the Clock widget, I want the hero time, date, and location readout to crossfade directionally in sync with the gliding city highlight pill—while normal 1-second clock ticks remain completely steady.
8. As a Windows user navigating tabs in NaphIsle Settings, I want the active sidebar pill to glide smoothly between tabs, the right-hand settings panel to crossfade directionally and reset scroll position to the top, and Windows reduced-motion settings to be respected.
9. As a Windows user on a 125%–200% fractional-DPI display or a 240Hz–360Hz+ monitor, I want every directional transition to use pure GPU `translateY + opacity` and demote back to `transform: none` the instant it settles, so that text and icons remain razor-sharp HD with zero idle CPU/GPU drain.
10. As a Windows user clicking the NaphIsle icon in the system tray once with the left mouse button, I want the island to expand or collapse immediately (showing itself first if hidden), so that I have 1-click access from the taskbar.
11. As a Windows user right-clicking the NaphIsle system tray icon, I want direct 1-click toggles with live checkmarks for `Keep Awake`, `Pause Clipboard History`, and `Start with Windows`—staying in sync even if toggled from the island or Settings—so that I don't need to open Settings for common actions.
12. As a Windows user docking the island on different setups, I want a `Position & Shape` submenu right inside the tray menu (`Notch`, `Floating Pill`, `Top`, `Bottom`, `Left`, `Right`) with live radio-style checkmarks, so that switching edges takes a single hover-click.
13. As a Windows user whose monitor woke from sleep or changed scaling, I want a `Re-anchor Island` tray action and an `Open Data Folder` shortcut right in the tray menu, so that recovery and local data access are always two clicks away.
14. As a Windows user looking at the system tray, taskbar, Settings window, and website, I want all icons to display the same crisp minimal monochrome NaphIsle display-and-island mark rather than a legacy `"N"` square.
15. As a prospective user reading the NaphIsle website and changelog before the first installer release, I want honest `"Free & Source-Available"` and `"First Release · Coming Soon"` copy without premature `v1.1`/`v1.3` version claims, so that official versioning starts cleanly when the first installer publishes.
16. As the author of NaphIsle, I want a clear Source-Available Personal Use License that keeps the app 100% free and auditable for individuals while prohibiting unauthorized re-hosting, cloning, rebranding, or binary redistribution, so that copycat sites and unauthorized mirrors clearly violate copyright.

## Implementation Decisions

### Directional Liquid Motion Primitives & Interruptibility
- Define dedicated motion primitives in the shared UI motion module: a critically damped directional widget switch spring, a snappy gliding rail-capsule spring, a quintic ease-out curve, and a pure `computeWidgetSlideDirection` helper that resolves rail travel direction (`+1` down / `-1` up) while honoring explicit wrap-around intent.
- Define `WIDGET_DIRECTIONAL_VARIANTS` parameterized by `{ direction, input }` so pointer/wheel switches travel `±18px` on the liquid spring (`160ms` fade-in / `140ms` exit) while keyboard arrows use a tighter `±8px` `90ms` enter / `75ms` exit curve.
- Compute transition direction and input mode synchronously during render via refs when the active widget changes, and pass the live `custom` object to both `<AnimatePresence mode="popLayout">` and the animated wrapper so mid-flight direction reversals always animate exiting content in the latest direction.
- Clip the expanded widget viewport (`overflow-hidden`), apply a 120ms wheel-scroll cadence guard to tame high-resolution trackpad momentum without slowing notched mouse wheels, and retain `crispTransformTemplate` on every animated wrapper so settled views reset to `transform: none`.
- Replace per-dot CSS `width`/`height` morphing on the vertical widget rail with a `<LayoutGroup>`-scoped gliding active capsule (`layoutId`) rendered via pure GPU transforms, paired with GPU hover micro-scaling on inactive dots and `aria-current="page"` semantics.

### Clock World-City & Settings Window Motion
- Track directional city-index changes in `ClockWidget` and animate the hero readout inside an `overflow-hidden` `<AnimatePresence mode="popLayout">` container keyed strictly by the selected city ID (never by the 1-second timer tick), using a unique `useId()`-scoped `layoutId` for the active city pill.
- Wrap the Settings window root in `<MotionConfig reducedMotion="user">`, add a gliding sidebar active indicator (`layoutId`), wrap the main content container in a directional `<AnimatePresence mode="popLayout">` panel crossfade with `crispTransformTemplate`, and reset scroll position to the top on tab switches.

### Live-Synced Native System Tray & Desktop Brand Icons
- Disable menu-on-left-click on the Tauri tray icon and bind `TrayIconEvent::Click` (`MouseButton::Left`, `MouseButtonState::Up`) to restore visibility if hidden and emit the island expand/collapse toggle event.
- Build the native tray menu with separator-grouped items, checkmark items (`Keep Awake`, `Pause Clipboard History`, `Start with Windows`), and a `Position & Shape` submenu (`Notch`, `Floating Pill`, `Top`, `Bottom`, `Left`, `Right`), storing cloned `CheckMenuItem` handles in shared backend state (`TrayMenuHandles`).
- Invoke a centralized `sync_tray_menu` helper from `update_settings`, `reset_settings`, `set_keep_awake`, timed Keep-Awake expiry, `set_clipboard_paused`, and tray menu click handlers so tray checkmarks stay synchronized bidirectionally across every entry point.
- Regenerate desktop PNG icons (`32×32`, `128×128`) and multi-resolution PNG-compressed `.ico` (`16`, `24`, `32`, `48`, `64`, `128`, `256`) via 4x-supersampled anti-aliased squircle rendering from the monochrome logo.

### Source-Available Licensing, README & Pre-Installer Copy
- Add a root **NaphIsle Source-Available Personal Use License** permitting free personal use, code auditing, local personal builds, and PRs to the official repository while prohibiting re-hosting, binary mirroring/redistribution, rebranding, and commercial distribution without written permission, and reference it from the desktop crate manifest via `license-file`.
- Align all repository documentation, desktop Settings footer, website metadata, hero/CTA/download/privacy/support copy, and changelog to **Free & Source-Available** with premature version strings removed and `/whats-new` consolidated into a single `"First Release · Coming Soon"` entry.

## Testing Decisions

- Test external behavior at pure logic seams and verify live rendering/build gates rather than asserting internal animation keyframes on brittle DOM mocks:
  - **TypeScript unit tests (`node:test`):**
    - `computeWidgetSlideDirection`: verifies downward (`+1`) and upward (`-1`) jumps along the rail plus explicit wrap-around preservation (`11 → 0` staying `+1`, `0 → 11` staying `-1`).
    - `WIDGET_DIRECTIONAL_VARIANTS`: verifies directional offset polarity (`+18` vs `-18` for pointer) and tighter keyboard amplitude (`+8`).
    - Existing `crispTransformTemplate`, `peek-policy`, and `idle-pill` test suites continue passing without regression.
  - **Rust & Workspace gates:**
    - `cargo clippy --all-targets -- -D warnings` (0 warnings), full `cargo test` suite (41/41 passing), workspace-wide `pnpm -r typecheck` across all 4 packages, and clean production `naphisle.exe` release build.
  - **Live browser verification:**
    - Verify Clock world-city switching (`Manila → London → Tokyo`), dot-rail navigation (`Now Playing`, `Weather`, `Clock`), mouse-wheel widget advancement (`Weather → System Vitals`), `aria-current="page"` updates, settled `transform: none` (`childCount: 1` with zero stuck exiting layers), and zero console errors on desktop viewport.
  - **Repository hygiene grep:**
    - Verify zero stray `MIT` / `open-source` claims and zero premature `v1.x` UI strings remain across active app, web, and README files.

## Out of Scope

- Publishing the first signed NSIS/MSI GitHub Release installer and tagging `v1.0.0` (deferred until the user is ready to cut the initial public release).
- Animated digit-by-digit odometer rolling on every 1-second Clock tick (deliberately excluded so continuous 1Hz animations never create idle GPU/CPU churn).
- Custom webview-rendered tray popup replacing the native Windows tray context menu (native Win32/Tauri menu stays lightweight, instant, and theme-consistent).

## Further Notes

- All workstreams in this spec are implemented, verified, and pushed to `origin/main` (`4feb2c3`, `98b6e77`, `2e91513`): **41/41** Rust unit tests passing, **0** strict clippy warnings, **4/4** workspace TypeScript typechecks green, **8/8** `node:test` UI logic tests passing, crisp supersampled tray/desktop icons verified, live browser motion & `transform: none` settle verified, and release `naphisle.exe` built cleanly.
