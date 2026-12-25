Status: ready-for-agent

# NaphIsle v1 — Liquid Dynamic Island for Windows & Companion Website

## Problem Statement

Windows desktop users lack a fast, unobtrusive, free, and open-source Dynamic Island–style hub that surfaces everyday system controls (time, media playback with lyrics, focus timers, scratchpad notes, notifications, clipboard history, per-app volume mixing, live coding-agent prompts, and quick-access pinned files) without cluttering the taskbar, blocking browser tabs or fullscreen apps, displaying hardcoded fake entries, or dropping frames during transitions.

## Solution

NaphIsle delivers a native Windows desktop utility paired with an interactive companion marketing website sharing a single core UI and contract layer. The desktop island anchors flush to any chosen monitor edge (as a sealed bezel notch or floating pill), stays click-through everywhere outside the visible pill, automatically hides for fullscreen or maximized apps on its monitor while supporting intentional edge-dwell reveal, reflects only real live data and real native app icons from the user's machine, and opens dedicated floating dark windows for Settings, full-resolution image Lightbox previews, and spacious text/note editing.

## User Stories

1. As a Windows user, I want a liquid-animated island docked flush to the top, bottom, left, or right edge of my chosen monitor with zero visible desktop wallpaper gap in notch mode, so that it feels native to the display bezel.
2. As a Windows user, I want to switch smoothly between notch and floating shapes in Settings without visual corner glitches or collapsed idle dimensions, so that I can match my desktop layout.
3. As a Windows user, I want everything outside the visible island pill to remain 100% click-through at 60–120fps, so that I can click browser tabs, New Tab buttons, and window controls seamlessly without lag.
4. As a Windows user, I want separate toggles to auto-hide the island for fullscreen apps and maximized windows scoped strictly to the island's monitor, so that work on a second display or typing cursor hiding never triggers false hides.
5. As a Windows user, I want to reveal a hidden island only by intentionally dwelling at the center 2px screen bezel strip, so that mousing over browser tabs never accidentally pops the island open.
6. As a Windows user, I want crisp obsidian floating tooltips on hover over island controls and the right-side widget dot rail, so that every icon and dot is immediately understandable without ugly OS tooltip boxes.
7. As a Windows user, I want a precision Clock widget auto-detecting my OS timezone with live tabular seconds, pulsing colon, day/night indicator, 12H/24H toggle, and editable world cities showing live mini-times and hour deltas, so that I can read global times at a glance.
8. As a Windows user, I want the closed pill to show live album artwork, a corner media service logo badge (Spotify, YouTube Music, YouTube, Apple Music, SoundCloud, Tidal, Deezer, Twitch, Netflix, VLC, or native app icon), scrolling track title and artist, and an animated equalizer while music plays, so that I know what is playing without clicking.
9. As a Windows user, I want Now Playing to detect streaming services played inside native apps and browser tabs (such as YouTube Music or SoundCloud in Brave/Chrome/Edge), so that the displayed service logo matches what I am actually listening to.
10. As a Windows user, I want Now Playing to show continuously advancing playback runtime, working scrubber seeking, subtle album-tinted ambient glow, synced clickable lyrics fetched automatically, per-app volume and mute that actually control the playing media app, and a button to focus the playing app window, so that media control is complete and accurate.
11. As a Windows user, I want a Focus Timer with Pomodoro (work, short break, long break, session count), Zen mode (ambient white/pink/brown noise + fullscreen screen-dim overlay), Timer, and Stopwatch with laps, quick duration preset pills, and a live progress bar, so that I can stay focused from the island.
12. As a Windows user, I want a local auto-saving Notes scratchpad with search, pinning, circular pin badges, interactive checkboxes with progress bars directly on cards, quick checklist insertion, one-click copy, and a pop-out full Note Editor window, so that I can capture quick thoughts or edit longer notes comfortably.
13. As a Windows user, I want an Inbox widget with square app-icon filter tiles showing real native Windows application icons and red unread badges, live notification peek banners that dynamically expand width and height for longer messages and pause auto-dismiss on hover, and clicking a notification to focus the source app, so that notifications stay readable and actionable.
14. As a Windows user, I want real Windows Action Center toasts mirrored into Inbox when running with package identity (via an optional Sparse Package helper) and local loopback HTTP delivery when running unpackaged, so that notifications work in both packaged and portable workflows.
15. As a Windows user, I want a local Clipboard history capturing text, links, files, and full-resolution screenshots without duplicate-resolution collisions, so that nothing I copy is lost.
16. As a Windows user, I want clicking a clipboard screenshot to open a full-resolution floating Lightbox window with Fit/100% zoom, real image re-copy to Windows clipboard, native Save As PNG, pin, and delete, so that I can inspect and reuse screenshots cleanly.
17. As a Windows user, I want single-clicking a clipboard text or link card to copy immediately, and double-clicking or clicking the edit action to open a full Text Editor that saves edits back to history and can open links in my default browser, so that I can fix snippets before pasting.
18. As a Windows user, I want a Volume Mixer with a tactile rotary master/microphone dial (with clean dead-zone clamping), real default output-device switching, real native Windows app icons per audio session, active-audio indicators, and paged/scrollable fader support for unlimited simultaneous audio apps, so that I can control every running app's volume smoothly.
19. As a Windows user, I want a Coding Agents widget that only displays live running developer tools detected on my machine or active sessions connected through the local hook bridge, with zero hardcoded providers or fake usage percentages, so that the UI never fabricates tools I do not have installed.
20. As a Windows user, I want a Files shelf where I can drag-and-drop or pick files via the native Windows multi-file dialog, preview pinned images in the full-res Lightbox, copy actual file-drop handles to the clipboard, reveal files in Windows Explorer, or open them directly without duplicating file data, so that working files stay within reach.
21. As a Windows user, I want hardware microphone and camera privacy dots in the closed pill driven by live Windows capability access state, with per-app ignore lists, so that I immediately notice active capture.
22. As a Windows user, I want Settings, Preview, and Zen Overlay windows to open cleanly without deadlocking WebView2 or flashing a white screen, and to persist all preferences and local data safely across upgrades, so that the desktop app feels reliable and polished.
23. As a visitor to the NaphIsle website, I want an interactive desktop simulator featuring the exact same 9 island widgets (including an in-page Lightbox/Editor modal fallback, fullscreen screen preview, feature showcase scenes, and download/changelog/support/privacy pages), so that I can test the full experience in my browser before downloading.

## Implementation Decisions

### Monorepo & Shared Architecture
- Organize the project as a four-package monorepo: a shared core types/adapter/defaults package, a shared React UI widget/shell package, a Next.js App Router marketing website, and a Tauri v2 desktop application with a native Rust backend.
- Keep NaphIsle 100% free and open-source (MIT) with no trial timers, license checks, or paywall gates.
- Share one backend adapter contract across both the desktop runtime and the web simulator so every widget renders identically in both environments while keeping real OS bindings strictly in the desktop adapter.
- Use independent hydration (`Promise.allSettled`) on startup with empty/neutral desktop defaults so desktop users never see demo/mock data flash before real system state loads.

### Native Windowing, Performance & Motion
- Keep the island overlay as a fixed-size transparent topmost canvas (`640×340` logical pixels) rather than resizing the OS window during animations, eliminating Windows WebView2 swapchain stalls and achieving smooth 60–120fps liquid spring motion.
- Drive click-through dynamically via a 30ms physical cursor hit-test loop that computes the exact visible pill/banner/expanded rectangle (including notch ears and floating edge-reveal bridges) and holds clickability open while right-click context menus are active.
- Strip native window frame styles, disable DWM corner rounding, anchor via physical `SetWindowPos` using per-monitor effective DPI (`GetDpiForMonitor`), and calibrate the exact WebView2 client origin via `ClientToScreen` with a 1px bezel seal bleed in notch mode (re-calibrated once after WebView2 attaches and whenever shape, edge, or monitor changes).
- Animate all four individual corner radii as numeric values (`borderTopLeftRadius`, `borderTopRightRadius`, `borderBottomRightRadius`, `borderBottomLeftRadius`) rather than toggling between single numbers and 4-value shorthand strings, preventing stuck oval shapes during floating-to-notch transitions.
- Avoid heavy `filter: blur()` on transparent WebView2 layers and avoid unnecessary root-level timers; keep animations GPU-composited (`transform`/`opacity`) with full `prefers-reduced-motion` guards and portal-rendered tooltips so tooltips never clip inside `overflow-hidden` shells.
- Create all secondary Tauri windows (Settings, Preview, Zen Overlay) strictly inside `async` commands and spawned tasks with explicit dark native window background colors and React error boundaries, avoiding the Windows WebView2 synchronous-command deadlock (`wry#583`) and white-flash init.

### Native Windows Platform Modules
- **Storage**: Local SQLite database in WAL mode under `%LOCALAPPDATA%\NaphIsle` with idempotent schema migrations (`ALTER TABLE` guards) and `#[serde(default)]` settings JSON deserialization for safe upgrades. Store full-resolution clipboard PNGs on disk in a dedicated subfolder, hash image content bytes for deduplication, and delete unreferenced image files when entries are deleted, cleared, or evicted.
- **Media & Lyrics**: Read Windows SMTC sessions on a dedicated blocking pool, extrapolate live track position using Windows FILETIME ticks plus playback rate with a monotonic fallback, cache album artwork per track, detect streaming services from both SMTC AUMIDs and visible browser window titles, resolve native `.exe` icons as fallback, read real WASAPI per-app volume/mute for the playing media source, and asynchronously fetch/parse synced LRC lyrics with Unicode-safe title cleaning.
- **Audio (WASAPI)**: Enumerate output/input devices and per-app audio sessions (strictly checking `IsSystemSoundsSession() == S_OK` and freeing COM `PWSTR` allocations), expose real default output-device switching via `IPolicyConfig::SetDefaultEndpoint`, extract real native Windows `.exe` icons (`SHGetFileInfoW` + `GetDIBits` → cached PNG data URI), and diff-gate IPC emissions excluding noisy peak meters.
- **Clipboard**: Poll Windows clipboard sequence numbers with self-write sequence tracking to avoid feedback loops; support `CF_UNICODETEXT`, multi-file `CF_HDROP`, and `CF_DIB` full-resolution capture + crisp downscaled thumbnails; write back real `CF_UNICODETEXT`, `CF_HDROP`, and 32-bit bottom-up `CF_DIB` images; provide native Windows Save As PNG export.
- **Notifications**: Poll WinRT `UserNotificationListener` with one-time capability detection that silently disables on unpackaged builds, alongside a local loopback HTTP `/notify` endpoint and Focus Assist quiet-hours awareness; automatically resolve and persist real native Windows `.exe` icons for notifying apps via live processes and Windows `App Paths` registry keys; include an optional Sparse Package registration script for unpackaged local builds.
- **Coding Agents**: Detect only real running developer tools via `CreateToolhelp32Snapshot` plus an authenticated-local loopback HTTP hook bridge with timeout cleanup and multi-segment request parsing; never fabricate hardcoded providers or fake usage bars.
- **Files & Privacy**: Provide native Windows multi-file picking (`GetOpenFileNameW`), image thumbnail downscaling, shell open (`ShellExecuteW`), Explorer reveal (`/select`), and `CF_HDROP` copy; monitor Windows `CapabilityAccessManager` registry keys with `ERROR_MORE_DATA`-safe value enumeration for live microphone and camera indicators.

### Preview / Lightbox & Widget Interactions
- Provide a unified `PreviewRequest` contract supporting four modes (`clipboard-image`, `clipboard-text`, `note`, `file-image`) handled by a dedicated floating Preview window on desktop and an in-page modal fallback on the web simulator.
- Dynamically size closed-pill media width (`256–348px`) and notification peek banners (`328×54px` to `468×88px` with 1–3 wrapped lines and hover-paused dwell timers) while syncing active bounds back to the Win32 hit-test loop.
- Remove the 6-app limit in Volume Mixer in favor of paginated/horizontally scrollable fader decks with live hovered session readouts and active-audio indicators.
- Validate external URLs strictly (`http://` / `https://`) before invoking OS shell open from the desktop Preview window.

## Testing Decisions

- Write behavior-focused tests at the highest stable seams rather than asserting on internal DOM classes or private helper structure.
- **Rust backend unit & integration seams**:
  - In-memory SQLite storage round-trips: note upsert/pin ordering/deletion, clipboard deduplication, clipboard text-to-link editing, distinct same-resolution screenshot hash preservation, pin-preserving clear, and notification icon persistence.
  - Media engine behavior: SMTC FILETIME position extrapolation (playing, paused, duration clamping) and media source classification across native apps and browser tab titles.
  - Lyrics parsing: synced LRC timestamp parsing/sorting and Unicode-safe track title cleanup.
  - Window geometry: edge-reveal strip rejection of browser tab-bar offsets and floating edge-reveal cursor bridge continuity.
  - Coding agents bridge: local HTTP prompt round-trip and zero-hardcoded-default empty state.
- **Workspace build & static verification seams**:
  - Strict TypeScript typechecking across all four monorepo packages.
  - Production frontend builds for both the Vite multi-entry desktop bundle (island, settings, preview, zen overlay) and Next.js static site routes.
  - Strict Rust `clippy --all-targets -- -D warnings` and release Tauri executable compilation.

## Out of Scope

- Paid licensing, activation keys, trial timers, telemetry, or cloud sync (NaphIsle is strictly local-first and MIT-licensed).
- Non-Windows desktop platforms (macOS and Linux window/audio/media backends are out of scope for v1).
- Signed Microsoft Store / MSIX publishing pipeline and auto-updater infrastructure (an opt-in local Sparse Package registration script is provided, while code-signed installer distribution is deferred).
- Built-in image annotation/cropping tools inside the Lightbox (v1 provides full-res viewing, Fit/100% zoom, Copy Image, and Save As PNG).

## Further Notes

- All features and bug fixes captured in this spec are already implemented and verified in the current repository (10/10 Rust unit tests passing, zero clippy warnings, 4/4 TypeScript typechecks passing, web and desktop release builds green).
- Future enhancements (e.g. NSIS/MSI release packaging, signed MSIX distribution, custom keyboard shortcuts, or additional widgets) can branch into new feature folders under `.scratch/<feature-slug>/`.
