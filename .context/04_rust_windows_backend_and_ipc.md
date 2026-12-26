# 04 — Native Rust Windows Backend & IPC Contracts

## 1. Rust Module Map (`apps/desktop/src-tauri/src/`)
| Module | Responsibility | Windows APIs |
| --- | --- | --- |
| `lib.rs` | `AppState`, 60+ Tauri commands, 4 async background loops, live-synced tray menu | Tauri v2 `WebviewWindow`, `TrayIconBuilder`, `CheckMenuItem` |
| `window_mgr.rs` | Multi-monitor geometry, `MonitorGeometrySig`, `AutoHideMode` (`Visible`/`Maximized`/`Fullscreen`), `DragWakeTracker`, click-through rects, window focusing | DWM, `EnumDisplayMonitors`, `GetDpiForMonitor`, `IsZoomed`, `SetWindowPos`, `GetAsyncKeyState` |
| `hotkey.rs` | Shortcut parser (`parse_hotkey_shortcut`) + dedicated message-loop worker (`HotkeyManager`) | `RegisterHotKey`, `UnregisterHotKey`, `GetMessageW`, `PostThreadMessageW` |
| `media.rs` | Multi-session SMTC enumeration (`GetSessions()`), sticky target selection, duplicate-AUMID disambiguation, browser window title collector | WinRT `GlobalSystemMediaTransportControlsSessionManager` |
| `audio.rs` | Master/input volume, output device switching, per-app sessions & peak meters | WASAPI (`IMMDeviceEnumerator`, `IAudioSessionManager2`, `IAudioEndpointVolume`) |
| `privacy_dots.rs` | Real-time mic/cam detection (`HKCU`+`HKLM` ConsentStore, WASAPI `eCapture`, locale-independent `WindowsCamera.exe` `EnumChildWindows`), browser call-site resolver | Registry, WASAPI, `EnumChildWindows`, `QueryFullProcessImageNameW` |
| `live_huds.rs` | Diff-tracked Power/Battery, Bluetooth connect + battery %, Caps/Num Lock, Brightness HUDs | `GetSystemPowerStatus`, `GetKeyState`, WinRT Bluetooth/Enumeration |
| `controls.rs` | Dedicated Keep-Awake thread, DDC/CI & WMI brightness, Wi-Fi/BT radio toggles, Lock/Sleep/Snip, virtual-screen Color Eyedropper | `SetThreadExecutionState`, `Dxva2`, WMI, WinRT `Radio`, GDI `BitBlt` |
| `files_shelf.rs` | File/folder metadata, thumbnails, native file picker, Explorer reveal, native OLE drag-out (`CF_HDROP`) | COM `IDataObject` + `IDropSource`, `OleInitialize`, `DoDragDrop` (STA) |
| `clipboard.rs` | Sequence-polled text/link/image/file capture & write-back with self-write suppression | Win32 Clipboard (`GetClipboardSequenceNumber`, `CF_HDROP`, `CF_DIB`) |
| `vitals.rs` | `VitalsSampler::sample()` (full) & `sample_compact()` (CPU/RAM/battery only), safe 2-step `terminate_process_safe` | `GetSystemTimes`, `GlobalMemoryStatusEx`, IPHelper, ToolHelp32 |
| `weather.rs` / `lyrics.rs` | Keyless Open-Meteo geocoding/forecast + IP detect; parallel LRCLIB / YTM / lyrics.ovh fetchers | WinHTTP |
| `updater.rs` | Strictly on-demand GitHub Releases latest-tag check (`check_for_updates_blocking`), semver comparator, safe URL allowlist, `UpdateCheckResult::error()` | WinHTTP (`api.github.com`) |
| `notifications.rs` | Focus Assist (`SHQueryUserNotificationState` excluding `QUNS_APP`) + optional WinRT toast poller | `SHQueryUserNotificationState`, WinRT `UserNotificationListener` |
| `agents.rs` | Running dev-tool process scanner + local loopback HTTP bridge (`/hook/claude`, `/notify`) | `tokio::net::TcpListener` (`127.0.0.1:0`) |
| `single_instance.rs` | Named mutex single-instance guard preventing duplicate tray/overlay processes | Win32 `CreateMutexW` |
| `storage.rs` / `autostart.rs` / `icons.rs` / `models.rs` / `error.rs` | SQLite WAL store, `HKCU\...\Run` autostart, `.exe` icon extraction, serde models, `NaphIsleError` | `rusqlite` (bundled), Registry, `SHGetFileInfoW` |

## 2. Background Service Cadences (`lib.rs::spawn_background_services`)
1. **Loopback Bridge:** Event-driven `127.0.0.1` HTTP server (coding agent hooks + `/notify`).
2. **30ms Cursor & Hit-Test Loop:** Zero-allocation lock-free check using `cached_monitor`, `hide_mode`, `edge_revealed`, `event_peek_active`, `os_file_drag_over`, `native_drag_out_active`, `DragWakeTracker`, and `autoHideDelayMs` leave-grace timer.
3. **500ms Clipboard Sequence Watcher:** Only reads clipboard & writes SQLite (via `spawn_blocking`) when `GetClipboardSequenceNumber` increments and wasn't self-written.
4. **500ms Master Tick Scheduler:**
   - Every `500ms`: `MonitorGeometrySig` live DPI/resolution re-anchor, `AutoHideState` diff, Lock Keys diff.
   - Every `1000ms`: Diff-gated SMTC media + lyrics spawn, Keep-Awake expiry check.
   - Every `1500ms`: WASAPI audio + Volume HUD diff.
   - Every `2000ms`: Privacy dots, WinRT toast poll (auto-disables if unpackaged), Power/Brightness HUDs (piggybacks passive idle battery), full Vitals **only if `vitals_polling == true`**.
   - Every `2500ms`: `VitalsSampler::sample_compact()` **only if `idlePill` selects `vitals` and full polling is off**.
   - Every `3000ms`: Running coding-agent process scan. Every `4000ms`: Bluetooth devices. Every `15m`: Weather refresh.

## 3. Critical Platform & Threading Invariants
- **Never block the Tokio runtime:** All Win32/COM/WinRT/SQLite/WinHTTP I/O runs inside `tokio::task::spawn_blocking` or dedicated OS threads.
- **Dedicated OS Threads Required:** `KeepAwakeManager` (`SetThreadExecutionState` is thread-affine), `start_native_file_drag` (`OleInitialize` + `DoDragDrop` requires STA with RAII guard resetting `native_drag_out_active`), and `HotkeyManager` (Win32 message queue initialized with `PeekMessageW` before thread-ID handoff).
- **Async Window Creation (`wry#583`):** Secondary Tauri windows (`open_settings_window`, `open_preview_window`, `set_zen_overlay`) MUST be `async` commands.
- **Bidirectional Tray Sync:** `AppState::sync_tray_menu()` updates all `CheckMenuItem` handles whenever settings, Keep-Awake, or clipboard pause state changes from any window or tray action; left-click toggles expand (`show_menu_on_left_click(false)`).
- **On-Demand Update IPC:** `get_app_version` returns `env!("CARGO_PKG_VERSION")`; `check_for_updates` runs `updater::check_for_updates_blocking` inside `spawn_blocking` strictly when clicked in Settings or the system tray (zero background timers).
- **NSIS Installer Hooks (`apps/desktop/src-tauri/nsis/hooks.nsh`):** Shared `NaphIsleStopRunningApp` macro runs in both `NSIS_HOOK_PREINSTALL` and `NSIS_HOOK_PREUNINSTALL` before `CheckIfAppIsRunning`; `NSIS_HOOK_POSTUNINSTALL` guards cleanup with `$UpdateMode <> 1`, removes `HKCU\...\Run\NaphIsle`, and deletes known `%LOCALAPPDATA%\NaphIsle` user-data files only when Tauri's default-unchecked `$DeleteAppDataCheckboxState = 1` (no blocking `MessageBox`).
