# 05 — Local SQLite Storage, Settings Schema & Privacy Boundaries

## 1. Storage Locations (`apps/desktop/src-tauri/src/storage.rs`)
All runtime state lives strictly inside `%LOCALAPPDATA%\NaphIsle` (no cloud database, no remote sync):
- `naphisle.db` — Bundled SQLite (`rusqlite`, `journal_mode = WAL`).
- `settings.json` — Pretty-printed JSON mirror of `NaphIsleSettings`.
- `clipboard-images/` — Saved full-resolution PNG screenshots referenced by `clipboard_items.image_path`.
- `bridge-port.txt` — Ephemeral local loopback port file for coding agent hooks.

## 2. SQLite Schema (`LocalStore::init_schema`)
| Table | Primary Key / Unique | Purpose |
| --- | --- | --- |
| `notes` | `id TEXT PK` | Auto-saved scratchpad notes (`title`, `body`, `pinned`, `created_at`, `updated_at`) |
| `clipboard_items` | `id TEXT PK`, `content_hash UNIQUE` | Deduplicated text/link/image/file history (`preview_url`, `image_path`, `file_name`, `pinned`, `timestamp`) |
| `notifications` | `id TEXT PK` | Local Inbox history (`app_name`, `app_key`, `title`, `body`, `read`, `icon_data_url`, `timestamp`) |
| `pinned_files` | `id TEXT PK`, `path UNIQUE` | Held file/folder references (`name`, `extension` (`"folder"` for dirs), `size_bytes`, `is_image`, `thumbnail_url`, `added_at`) |
| `lyrics_offsets` | `track_key TEXT PK` | Per-track user sync offset (`offset_ms`, `updated_at`) |
| `lyrics_cache` | `track_key TEXT PK` | Persisted timed/plain lyrics (`lines_json`, `synced`, `source`); empty results are never persisted |
| `weather_cache` | `location_key TEXT PK` | 15-minute TTL Open-Meteo forecast cache (`payload_json`, `updated_at`); stale cache used offline |

- **Idempotent Migrations:** `init_schema` runs safe `ALTER TABLE ... ADD COLUMN` migrations for pre-existing databases (`clipboard_items.image_path`, `notifications.icon_data_url`).

## 3. `NaphIsleSettings` Persistence & Upgrade Contract
- Defined symmetrically in `packages/island-core/src/types.ts` and `apps/desktop/src-tauri/src/models.rs` (`#[serde(rename_all = "camelCase", default)]`).
- **Nested Deep-Merge Keys:** `update_settings` in `lib.rs`, `SettingsApp.tsx`, and `MockIslandAdapter` MUST deep-merge `focus`, `liveHuds`, `weather`, `idlePill`, and `globalHotkey` so partial updates never overwrite sibling fields.
- **Upgrade Rules:**
  - `NaphIsleSettings::normalize_widget_lists()` appends newly introduced widgets to `widgetOrder` and `enabledWidgets` without re-enabling widgets the user previously disabled.
  - Pre-existing `settings.json` files missing newer keys cleanly deserialize defaults (`peekOnEventsWhileHidden: true`, `idlePill: { enabled: true, leftSlot: "clock", rightSlot: "weather", timeFormat: "auto" }`, `globalHotkey: { enabled: true, shortcut: "Alt+Shift+N" }`).
  - `hasCompletedFirstLaunch`: `false` on fresh install (missing `settings.json`), treated as `true` when loading a legacy `settings.json` missing the key (so upgraded users are never spammed), and preserved as `true` by `NaphIsleSettings::for_reset()` on Settings reset.
  - `reset_settings` restores `NaphIsleSettings::for_reset()`, syncs autostart Registry, re-anchors monitor, reapplies default hotkey, syncs tray checkmarks, and broadcasts `naphisle:settings` + `naphisle:hotkey-status`.
  - **Uninstall Cleanup:** `hooks.nsh` preserves `%LOCALAPPDATA%\NaphIsle` during upgrades (`$UpdateMode = 1`) and silent/default uninstalls; only when `$UpdateMode <> 1` and `$DeleteAppDataCheckboxState = 1` does it delete known data files (`naphisle.db*`, `settings.json*`, `bridge-port.txt`, `clipboard-images/`) and non-recursive `RMDir "$LOCALAPPDATA\NaphIsle"`.

## 4. Network & Privacy Boundaries
- **Zero Telemetry / Zero Auth:** No analytics, crash reporting, hardware IDs, or license servers.
- **Loopback-Only Server:** Coding Agents & `/notify` HTTP bridge binds exclusively to `127.0.0.1` (never `0.0.0.0`).
- **Opt-In / Public Keyless Lookups Only (3 features):**
  - Weather: Open-Meteo geocoding/forecast (`weather.rs`) + opt-in IP city detection only when requested or configured.
  - Lyrics: Public keyless LRCLIB / YouTube Music timed / lyrics.ovh lookups for currently playing tracks (`lyrics.rs`), cached locally in SQLite.
  - On-demand Updates: Read-only GitHub Releases API check (`updater.rs`) triggered strictly by clicking *Check for Updates* in the system tray or *Settings → Privacy & Data* (zero startup or timer polling).
- **URL Safety:** `open_external_url` strictly rejects any URL not beginning with `http://` or `https://`.
- **Privacy Sensors:** `privacy_dots.rs` reads local Windows Registry, WASAPI session state, and window titles only — never opens or records from microphone or camera streams.
