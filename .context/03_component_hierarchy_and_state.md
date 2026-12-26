# 03 — Component Hierarchy, State Machines & Pure Policies

## 1. `IslandShell` (`packages/island-ui/src/IslandShell.tsx`)
Central stateful shell shared by desktop and web simulator.
- **Bounds Clamps:** `MIN_PILL_WIDTH=148`, `MIN_PILL_HEIGHT=28`, `MAX_CANVAS_PILL_WIDTH=560`, `MAX_CANVAS_PILL_HEIGHT=300`; expanded presets: `standard (420×210)`, `wide (556×210)`, `tall (420×280)`.
- **Closed Pill Render Priority (highest → lowest):**
  1. `effectiveDragOver` (`isDragOver || osFileDrag.active`) → `292×54` dashed drop-zone pill
  2. `banner` (incoming Inbox notification peek) → dynamic 1/2/3-line width (`328–468px`)
  3. `controls.eyedropperActive` → live `#HEX` swatch pill (`228×36`)
  4. `liveHud` (Volume, Brightness, Power, Bluetooth, Lock Key, Focus Complete, Privacy sentence, Color Picked)
  5. `welcomePeek` (one-time calm first-launch desktop welcome pill: `"NaphIsle is ready · <hotkey> or hover"`, auto-clears after ~5.5s or on hover/click/expand, never triggers in web simulator or upgraded installs)
  6. Active `media.isPlaying || focusTimer.running` → track marquee/EQ or live countdown
  7. Idle customizable slots (`resolveIdlePillSlots`) → balanced pair, snug centered single, or minimal blank pill
- **Expanded Mode:**
  - Top collapse handle (`scaleX` hover), `overflow-hidden` directional widget viewport (`120ms` wheel debounce, arrow keys, dot clicks), right `<LayoutGroup>` vertical dot rail with gliding `layoutId="island-rail-active-dot"` capsule, and expanded drag-over drop overlay.
  - Focus Timer completion triggers `focus-complete` HUD strictly outside React state updaters to avoid StrictMode double-fire.

## 2. Pure Logic Seams (Unit-Tested via `node:test`)
- **`packages/island-ui/src/peek-policy.ts`:**
  - `classifyLiveHudPriority`: `passive` (media, privacy, banner) | `hardware` (volume, brightness, lock-key, bluetooth, AC power) | `critical` (low-battery, focus-complete, coding-agent prompt).
  - `shouldAllowEventPeek` / `evaluateActiveEventPeek`: gates auto-hide peeks (including `welcomePeekActive`) across `visible` / `maximized` / `fullscreen`, Focus Assist quiet mode, and `peekOnEventsWhileHidden`.
  - `formatFirstLaunchWelcomeMessage` / `shouldTriggerFirstLaunchPeek`: builds hotkey-aware welcome message and gates trigger strictly to `adapter.mode === "desktop"` when `!hasCompletedFirstLaunch`.
  - `resolvePeekClickWidget`: deep-links clicked peek pill to matching widget with disabled-widget fallback.
- **`packages/island-ui/src/idle-pill.ts`:**
  - `resolveIdlePillSlots`: evaluates 8 slot kinds (`none`, `clock`, `date`, `weather`, `battery`, `files`, `inbox`, `vitals`), hides empty/unsupported conditional slots, applies `Date + Clock` fallback strictly for default `Clock + Weather` before city setup.
  - `computeIdlePillBounds`: 4px-aligned snug widths (`148/152px` blank, `152–220px` single, `204–284px` pair).
  - `resolveIdleSlotClickWidget`: deep-links clicked idle slot directly to its widget (`clock`/`date`→`clock`, `weather`→`weather`, `battery`/`vitals`→`vitals`, `files`→`files`, `inbox`→`inbox`).
- **`packages/island-ui/src/motion.ts`:** `computeWidgetSlideDirection`, `crispTransformTemplate`, `WIDGET_DIRECTIONAL_VARIANTS`.

## 3. Twelve Widgets (`packages/island-ui/src/widgets/`)
`ClockWidget` (shared `timeFormat` + directional city crossfade), `NowPlayingWidget` (always-visible source pill + multi-source SMTC switcher + synced lyrics + per-app volume), `FocusTimerWidget`, `NotesWidget`, `InboxWidget`, `ClipboardWidget`, `VolumeMixerWidget`, `QuickControlsWidget`, `WeatherWidget`, `SystemVitalsWidget` (on-demand polling only), `CodingAgentsWidget`, `FilesWidget` (folders, `Clear`, 6px pointer threshold native OLE drag-out).

## 4. Desktop Settings & Web Simulator
- **`apps/desktop/src/settings/SettingsApp.tsx`:** 8-tab sidebar with gliding `layoutId` pill (`Appearance & Idle`, `Behavior & Hotkey`, `Widgets`, `Live HUDs & Weather`, `Clock`, `Focus Timer`, `Coding Agents`, `Privacy & Data`), live `IdlePillPreview`, tactile `ToggleSwitch`, interactive hotkey recorder + conflict status badge, inline Weather search/detect, Focus/Zen editors, Ignored Privacy Apps chips, on-demand **Updates & Version** card (`getAppVersion` + manual `checkForUpdates` + `openExternalUrl`), and 2-step `Reset Settings to Defaults`.
- **`apps/web/src/components/` & `src/lib/release.ts`:** `Navbar`, `HeroAsciiField`, `LaptopSimulator` (mounts real `IslandShell` with `MockIslandAdapter` + 2-source demo media), `FeatureScenes`, `EverydayGrid`, `Footer`, plus atomic `PUBLISHED_RELEASE_VERSION` cutover (`getReleaseAssets`) driving `/download` (NSIS/MSI/SHA256SUMS + SmartScreen guidance) and `/whats-new`.
