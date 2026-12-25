Status: ready-for-agent

# NaphIsle v1.2 — Auto-Hide Event Peeking, Rich Privacy Alerts, Cross-Source Media Switching, Drag-and-Drop File Shelf, Crisp 360Hz+ Multi-DPI Rendering & Minimal Brand Icon

## Problem Statement

While NaphIsle v1.1 introduced live HUDs, 12 widgets, and bezel-flush styling, day-to-day desktop use revealed six friction points:

1. **Silent auto-hide swallowed live events:** Maximized windows (Chrome, VS Code, File Explorer) and true fullscreen apps (games, movies) were collapsed into a single hidden state, causing Caps Lock, Volume, Brightness, Notifications, track changes, and Focus Timer completions to render off-screen where users could neither see nor click them.
2. **Incomplete Camera/Mic privacy detection and terse browser labels:** Registry-only polling missed first-run sessions without a stop timestamp, missed the built-in Windows Camera app on Windows 11 builds omitting `LastUsedTimeStart`, displayed raw Store package identifiers, showed only `"Brave"` / `"Chrome"` during web calls like Google Meet, and used terse badge labels instead of natural sentences.
3. **Single-player SMTC lock-in:** With multiple media apps open simultaneously (e.g., Spotify + Brave + VLC), Windows SMTC only controlled one active session, forcing users to open background apps to pause, skip, scrub, or adjust volume; duplicate browser-profile/PWA AUMIDs were also dropped and the single-source pill bar hid on desktop.
4. **Incomplete desktop file drag-and-drop:** Dragging files from a maximized File Explorer toward the top edge never woke an auto-hidden island, showed no hover prompt during native drags, lacked folder styling and a Clear action, and offered no native Windows drag-out into Discord, Chrome, or Explorer.
5. **Fractional-DPI blur, idle background polling overhead, and stale geometry on display changes:** On 125%–200% DPI screens, auto-hide spring animations left Chromium/WebView2 on a blurry GPU bitmap layer; off-screen CSS animations and 33x/sec monitor enumerations burned unnecessary idle cycles on high-refresh monitors; and live Windows DPI/resolution changes left the canvas off-center until restart.
6. **Placeholder web logo & missing favicons:** The companion landing page used a generic geometric `"N"` placeholder and shipped no browser favicon or Apple touch icon set.

## Solution

NaphIsle v1.2 resolves all six areas cleanly across the native Windows backend, shared UI, desktop shell, and companion landing page:

1. **Tiered Auto-Hide Event Peek Engine:** Splits auto-hide detection into `Visible`, `Maximized`, and `Fullscreen` (keeping maximized windows classified as `Maximized` even under an auto-hidden taskbar). Live events wake a maximized-hidden island as a clickable pill that pauses retraction on hover, deep-links to the matching widget on click, respects Windows Focus Assist for passive events, keeps true fullscreen silent except for critical alerts (Low Battery, Focus Timer complete, Coding Agent prompt), and exposes one global toggle in Settings.
2. **Real-Time Privacy Detection & Natural Call-Site Alerts:** Fixes first-run Registry session checks, scans both user and machine ConsentStore hives, layers real-time WASAPI capture microphone detection and locale-independent Windows Camera active-window detection, resolves browser call websites (`Google Meet`, `Zoom`, `Microsoft Teams`, `Messenger`, `Discord`, `Slack`, `WhatsApp`, `Twitch`, etc.) from visible window titles, and displays auto-fitted natural pills (`"<App> is using your camera"`, `"<App> is using your microphone"`, or `"<App> is using your camera & mic"`).
3. **Cross-Source Media Switching:** Enumerates all active and paused Windows SMTC sessions (playing-first, disambiguating duplicate AUMIDs), displays an always-present source pill bar in Now Playing (showing the active player cleanly and sliding in 2nd/3rd players automatically), and lets users swap controls, scrubber, synced lyrics, and per-app WASAPI volume non-destructively without opening or pausing other apps—with 2-source parity in the web simulator.
4. **Bidirectional Drag-and-Drop File & Folder Shelf:** Auto-wakes the drop target when dragging files or folders from Explorer/Desktop into the top-center zone (ignoring browser-tab/titlebar drags and staying disabled in true fullscreen), renders a dashed drop-zone pill and expanded overlay with adaptive wording (`"Drop to hold in NaphIsle"` / `"Drop N files to hold"` + `"Release to keep within reach"`), supports folders and a `Clear` header action, and provides native Windows OLE drag-out (`CF_HDROP`) for single or multi-selected items while keeping them pinned until removed.
5. **360Hz+ Fluid Animations, Zero Idle CPU Drain & Crisp Multi-DPI Re-Anchoring:** Eliminates permanent GPU layer locks and fractional `scale` text transitions, demotes settled transforms back to `transform: none` for 1:1 DirectWrite sharpness at any DPI, caches resolved monitor geometry out of the 30ms hit-test hot loop, pauses off-screen infinite CSS animations when hidden, tunes VSync springs (`restDelta: 0.35`, `restSpeed: 10–12`) for clean 240Hz/360Hz/500Hz+ settle, adds desktop `<MotionConfig reducedMotion="user">`, and auto-re-anchors the island live on Windows DPI/resolution/monitor changes.
6. **Minimal Monochrome Web Logo & Favicons:** Introduces a flat, zero-glow `#0A0A0A` / `#FFFFFF` display-and-island icon wired into the landing page Navbar/Footer and shipped as an anti-aliased multi-size web favicon and touch icon set.

## User Stories

1. As a Windows user working in a maximized browser or editor, I want Caps Lock, Num Lock, Volume, Brightness, Charger plug/unplug, and Bluetooth connect/disconnect HUDs to slide down smoothly and retract after ~1.8–2.3s, so that hardware feedback stays visible without losing auto-hide.
2. As a Windows user working in a maximized app, I want incoming notifications to pop down as a clickable peek pill for ~4.4–6.4s, so that I can read or open alerts immediately.
3. As a Windows user listening to music while working in a maximized app, I want a brief ~2.6s track-change peek with album art and song title when a new song starts (without firing on startup or same-track pause/resume), so that I know what just began playing.
4. As a Windows user running a Pomodoro, Zen, or countdown timer, I want a `"Focus complete"` / `"Break over"` / `"Timer finished"` pill to break through even over true fullscreen apps, so that I never miss a completed session.
5. As a Windows user copying text all day, I want routine Clipboard copies (`Ctrl+C`) to stay hidden rather than peeking the island, so that copying never spams the top edge.
6. As a gamer or fullscreen video viewer, I want routine HUDs, song changes, privacy peeks, and notifications to stay hidden in true fullscreen while critical alerts (Low Battery, Focus Timer complete, Coding Agent prompts) still break through, so that immersion is preserved without missing urgent events.
7. As a Windows user with an auto-hidden taskbar, I want maximized framed apps to remain classified as `Maximized` rather than `Fullscreen`, so that live HUDs still pop down over everyday apps.
8. As a Windows user hovering a peeked pill, I want auto-retraction to pause while my cursor rests on it and resume smoothly when I leave, so that alerts never vanish mid-read.
9. As a Windows user clicking a peeked pill, I want the island to deep-link straight to the matching widget (`Notification` → Inbox, `Volume` → Volume Mixer, `Media` → Now Playing, `Brightness/Power/Bluetooth/Eyedropper` → Quick Controls, `Focus Timer done` → Focus Timer) with fallback when disabled, so that every click lands in the right place.
10. As a Windows user with Focus Assist / Do Not Disturb enabled, I want passive peeks (Notifications, Media track changes, Privacy starts) suppressed while direct hardware HUDs and Focus Timer completions stay responsive—without normal Microsoft Store apps falsely triggering quiet mode.
11. As a Windows user who prefers zero automatic pop-downs while hidden, I want a single `"Pop down for live alerts & HUDs while hidden"` toggle (default on) in Settings → Appearance & Edge, so that I can disable peeking in one click.
12. As a Windows user opening the built-in Windows Camera app or Voice Recorder, I want NaphIsle to detect them immediately and show `"Camera is using your camera"` or `"Voice Recorder is using your microphone"` (not raw Store package IDs), so that privacy alerts work reliably out of the box.
13. As a Windows user joining a web call in Brave, Chrome, or Edge (e.g., Google Meet, Zoom, Messenger, Microsoft Teams), I want NaphIsle to identify the call site and display `"Google Meet is using your camera"`, `"Google Meet is using your microphone"`, or `"Google Meet is using your camera & mic"` when both sensors are active together, so that privacy alerts name the actual service.
14. As a Windows user with multiple media apps open (e.g., Spotify desktop + Brave + VLC, or multiple browser profiles/PWAs), I want an inline source-switcher pill bar in Now Playing showing all open playing and paused sessions (playing first with a live green dot) so that I can swap artwork, lyrics, scrubber, volume, and transport controls non-destructively without opening or pausing other players.
15. As a Windows user with a single media player open, I want Now Playing to still display that active source's crisp pill cleanly at the top (matching the companion website), with 2nd/3rd players sliding in automatically beside it when opened.
16. As a Windows user whose selected media player closes, I want NaphIsle to clear my sticky selection and fall back smoothly to the next playing or Windows-current session, so that controls never get stuck on a dead player.
17. As a visitor to the NaphIsle marketing website, I want the interactive Now Playing simulator to include two independent demo sources (`Spotify` and `YouTube Music`), so that I can try Cross-Source Media Switching directly in the browser.
18. As a Windows user dragging files or folders from a maximized File Explorer or Desktop toward the top-center of my screen, I want the island to wake automatically and display a dashed drop-zone pill (or expanded overlay when open) reading `"Drop to hold in NaphIsle"` (or `"Drop N files to hold"`) and `"Release to keep within reach"`, while ignoring browser-tab/titlebar drags and staying disabled in true fullscreen games.
19. As a Windows user dropping folders alongside files, I want folders pinned with a distinct folder icon and `"FOLDER"` label, deduplicated by path without duplicating disk data, plus a quick `Clear` action in the Files header.
20. As a Windows user with held files or folders in the island, I want to drag a single item or multi-selected group straight out of the Files shelf into Discord, Chrome, Slack, or File Explorer using native Windows drag-and-drop while keeping items pinned until I remove or clear them.
21. As a Windows user on a 125%, 150%, 175%, or 200% DPI display—and when changing display scaling or resolution live in Windows Settings—I want text, icons, and notch edges to stay razor-sharp HD after every hide/reveal or widget switch and stay centered automatically without restarting.
22. As a Windows user on a 240Hz, 360Hz, or 500Hz+ monitor who cares about battery life and thermal quietness, I want springs to track native display refresh rate smoothly while shutting down off-screen CSS animations, sub-pixel tail frames, and redundant monitor enumerations so idle CPU/GPU drain stays near zero.
23. As a visitor to the NaphIsle landing page, I want a crisp, flat, zero-glow minimal display-and-island icon in the Navbar, Footer, browser tab favicon, and Apple touch icon, so that the brand feels cohesive and restrained.

## Implementation Decisions

### Auto-Hide State Machine & Event Peek Policy
- Split auto-hide into a 3-state `AutoHideMode` (`visible`, `maximized`, `fullscreen`) bundled with Focus Assist state in `AutoHideState { mode, focusAssistQuiet }` on `naphisle:hide-state` (retaining legacy `naphisle:fullscreen-hidden`).
- Store `hide_mode` lock-free as an atomic byte alongside atomic `event_peek_active`, `os_file_drag_over`, and `native_drag_out_active` flags plus a cached `MonitorRect` in shared backend state so the 30ms hit-test loop never invokes `EnumDisplayMonitors` or contends on locks.
- Classify foreground windows via a pure `classify_auto_hide_mode` helper inspecting D3D/busy state, monitor bounds, `IsZoomed`, and `WS_CAPTION | WS_THICKFRAME` styles so maximized framed windows under an auto-hidden taskbar remain `Maximized`.
- Restrict Focus Assist detection to explicit quiet/presentation/fullscreen states (`QUNS_QUIET_TIME`, `QUNS_PRESENTATION_MODE`, `QUNS_BUSY`, `QUNS_RUNNING_D3D_FULL_SCREEN`), avoiding false positives from Microsoft Store apps (`QUNS_APP`).
- Add `peekOnEventsWhileHidden` (default `true` via `serde(default)`) to `NaphIsleSettings` with a single toggle in Settings → Appearance & Edge.
- Centralize frontend peek priority (`passive` / `hardware` / `critical`), hide-mode + Focus Assist gating, and click deep-link resolution in a pure policy module; sync `eventPeeking` to both the desktop wrapper and backend `set_event_peek_active`; add `focus-complete` and `privacy` (`mic` / `cam` / `both`) `LiveHudEvent` variants; guard media/privacy peeks behind post-hydration refs; and unify hover-to-pause-retract on the closed pill body.

### Real-Time Camera/Mic Privacy & Browser Call-Site Resolution
- Fix Registry `ConsentStore` active-session detection (`start > 0 && stop.unwrap_or(0) == 0`) across both `HKCU` and `HKLM` (packaged and `NonPackaged`).
- Prettify raw paths and Store `PackageFamilyName` entries (`Microsoft.WindowsCamera` → `"Camera"`, `Microsoft.WindowsSoundRecorder` → `"Voice Recorder"`, `Microsoft.ScreenSketch` → `"Snipping Tool"`, etc.) and match ignore lists against raw and resolved names.
- Layer real-time WASAPI capture-endpoint (`eCapture`) active-session enumeration for microphones and locale-independent `WindowsCamera.exe` active-window detection (`EnumChildWindows` inside visible non-minimized `ApplicationFrameHost` windows) for Camera.
- Reuse the browser window-title collector through a pure `resolve_browser_call_site` matcher to identify active web call platforms (`Google Meet`, `Zoom`, `Microsoft Teams`, `Messenger`, `Discord`, `Slack`, `WhatsApp`, `Twitch`, `Jitsi Meet`, `Webex`, `Loom`, `StreamYard`, `Whereby`), falling back to the browser name.
- Render natural sentence privacy pills (`"<App> is using your camera"`, `"<App> is using your microphone"`, `"<App> is using your camera & mic"`) with dynamic 4px-aligned widths (`256px–392px`) and single/dual glowing dots.

### Cross-Source Media Switching
- Extend `MediaState` with `activeSessionId` and `sessions: MediaSessionSummary[]` and expose `select_media_session` on both the Tauri adapter and shared mock adapter.
- Enumerate all SMTC sessions via `GetSessions()`, disambiguate duplicate `SourceAppUserModelId`s via deterministic `#<n>` suffixes (`make_unique_session_id`), sort playing sessions first (`sort_session_summaries`), maintain a sticky `preferred_source_app` in the media cache with automatic cleanup on session exit (`pick_active_session_index`), and route `read_smtc_media_state`, `send_smtc_command`, `seek_smtc`, per-app WASAPI volume, and lyrics to the resolved target session.
- Rebase timeline extrapolation whenever the active source changes and include `activeSessionId` + session summaries in the 1s poll diff signature so secondary session changes propagate immediately.
- Render an inline source pill strip at the top of `NowPlayingWidget` whenever `hasSession` is true (always showing the active source, becoming an interactive tablist when 2+ sources are open) and seed 2 independent demo sources (`Spotify` + `YouTube Music`) in the mock adapter.

### Bidirectional Drag-and-Drop File & Folder Shelf
- Drive drag-in auto-wake through a pure `DragWakeTracker` in the 30ms hit-test loop: only left-button drags starting *outside* the 72px docked edge band and sweeping into the centered drop-catch zone disable click-through, and waking stays disabled during true fullscreen or active drag-out.
- Hook native Tauri v2 `WindowEvent::DragDrop` (`Enter`, `Leave`, `Drop`) to update `os_file_drag_over` and emit `naphisle:file-drag { active, count }` with a `!left_down` safety reset.
- Prioritize active file drags at the top of closed-pill bounds (`292×54`) with a dashed drop-zone pill and expanded-card drop overlay showing adaptive wording, wake the desktop auto-hide wrapper during `osFileDragActive`, classify directories as `extension: "folder"` without schema changes, and add `clear_pinned_files`.
- Implement native Windows OLE drag-out (`start_native_file_drag`) on a dedicated STA thread via `OleInitialize` + `DoDragDrop` with custom COM `IDataObject` (`CF_HDROP` double-null UTF-16 `DROPFILES` + `SHCreateStdEnumFmtEtc`) and `IDropSource`, guarded by an RAII reset flag and triggered on a 6px pointer-drag threshold in the Files widget while retaining items until manually removed/cleared.

### 360Hz+ Fluid Animations, Zero Idle CPU Drain & Multi-DPI Re-Anchoring
- Remove permanent GPU-layer locks (`transform: translateZ(0)`, `contain: paint`, permanent `will-change`) and fractional `scale` text transitions; snap resting pill widths to clean 4px multiples; replace layout-thrashing hover `transition-all` / width transitions on the close handle with GPU `scaleX`; and wrap the desktop app root in `<MotionConfig reducedMotion="user">`.
- Apply `crispTransformTemplate` on animated island wrappers to clear residual sub-pixel transforms to `"none"` once settled within `0.25px` of `(0, 0)`, moving floating mode's 8px inset to CSS flex padding so both `notch` and `floating` demote cleanly to 1:1 DirectWrite rendering.
- Tune VSync spring settle thresholds (`restDelta: 0.35`, `restSpeed: 10–12`) so native high-refresh animations (240Hz/360Hz/500Hz+) finish cleanly without spinning idle sub-pixel frames, and pause infinite CSS animations (`ni-eq-bar`, `ni-marquee-track`, `ni-shimmer-text`) via `data-hidden="true"` whenever auto-hidden.
- Track `MonitorGeometrySig` (handle, bounds, milli-DPI) and re-configure + re-anchor the island canvas + refresh `cached_monitor` on both `WindowEvent::ScaleFactorChanged` and diff-gated geometry changes in the 500ms loop.

### Minimal Monochrome Web Logo & Favicons
- Generate a flat, zero-glow `#0A0A0A` / `#FFFFFF` display-and-island icon via Nano Banana, normalize compression noise to lossless matte obsidian + white PNG for the web Navbar and Footer `BrandMark`, and export 4x-supersampled anti-aliased squircle Next.js App Router favicons (`favicon.ico` 16/32/48, `icon.png` 64×64, `apple-icon.png` 180×180).

## Testing Decisions

- Focus tests on external behavior at the highest pure seams (classifiers, state machines, encoders, session selection, policy helpers, transform demotion, and persistence upgrades) rather than fragile DOM or live-window mocks.
- **Rust unit test seams:**
  - Auto-hide classification (`D3D/busy`, borderless F11, maximized with auto-hidden taskbar, normal maximized, floating, toggle gating).
  - Drag-wake tracker (tab-bar/titlebar suppression, Explorer upward drag activation, true fullscreen suppression, release reset).
  - Monitor geometry signature equality/inequality across DPI and resolution changes.
  - Privacy detection (first-run absent `LastUsedTimeStop`, active `0`, stopped session, Store/desktop prettification, browser call-site resolution for Google Meet, Zoom, Messenger, and browser fallback).
  - Media session switching (`pick_active_session_index` sticky + fallback, `sort_session_summaries` playing-first, `make_unique_session_id` duplicate-AUMID disambiguation).
  - File shelf encoding & directories (`encode_dropfiles_wide_list` double-null UTF-16, directory `folder` classification).
  - Legacy settings deserialization (`peek_on_events_while_hidden == true`).
- **TypeScript unit test seams (`node:test`):**
  - `peek-policy`: priority tiers, maximized vs. fullscreen + Focus Assist + master toggle gating, `evaluateActiveEventPeek`, and `resolvePeekClickWidget` with disabled-widget fallback.
  - `motion`: `crispTransformTemplate` clearing numeric and pixel-string sub-pixel transforms to `"none"` while preserving active off-rest translations.
- **Static, browser & build gates:**
  - `cargo test`, `cargo clippy --all-targets -- -D warnings`, workspace `pnpm -r typecheck` across all 4 packages, `impeccable` `detect.mjs` (`0` findings), live browser verification of Navbar/Footer logo and HTTP 200 favicons on desktop viewport, and clean production `naphisle.exe` release build.

## Out of Scope

- Capturing external Windows Action Center toast notifications on unpackaged `.exe` builds (requires MSIX / Sparse Package identity or UI Automation toast watcher; separate follow-up slice).
- Controlling multiple independent media tabs *within the same Chromium browser process* (Windows SMTC exposes 1 session per browser process; separate apps/browsers/profiles switch natively, while same-browser multi-tab control would require an optional local MV3 companion extension in a future slice).
- Updating the Windows desktop executable's `.ico` / taskbar icons to the new monochrome web mark (kept strictly to the landing page per scope; trivial follow-up if desired).
- Managed file vault copying or multi-action drop trays (ZIP / OCR / format convert).

## Further Notes

- All six v1.2 workstreams are implemented and verified in the current workspace: **39/39** Rust unit tests passing, **0** strict clippy warnings, **4/4** workspace TypeScript typechecks green, **5/5** `node:test` policy/transform tests passing, **0** `impeccable` detector findings, live browser logo & favicon HTTP 200 verification passing, and release `naphisle.exe` built cleanly.
