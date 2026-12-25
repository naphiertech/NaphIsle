<div align="center">
  <img src="apps/desktop/public/naphisle-logo.png" alt="NaphIsle" width="72" height="72" />
  <h1>NaphIsle</h1>
  <p><strong>Free, source-available Dynamic Island for Windows 10 &amp; 11.</strong></p>
  <p>
    Built natively in <strong>Rust (Tauri v2, Win32, WinRT, WASAPI, SQLite)</strong> with a shared <strong>React + TypeScript</strong> island UI and an interactive <strong>Next.js</strong> companion simulator.
  </p>
  <p>
    <img src="https://img.shields.io/badge/platform-Windows%2010%20%26%2011-0a0a0a?style=flat-square" alt="Windows 10 & 11" />
    <img src="https://img.shields.io/badge/stack-Rust%20%2B%20Tauri%20v2%20%2B%20TypeScript-0a0a0a?style=flat-square" alt="Rust + Tauri v2 + TypeScript" />
    <img src="https://img.shields.io/badge/license-Source--Available-0a0a0a?style=flat-square" alt="Source-Available License" />
  </p>
</div>

---

## Highlights

- **Customizable Idle Pill & Direct Deep-Linking** — Configure independent Left and Right closed-pill slots (`Clock`, `Date`, `Weather`, `Battery`, `Pinned Files`, `Unread Inbox`, `CPU / RAM`, or `None`) or turn idle slots off for a blank stealth notch. Click any idle slot to jump straight into its matching widget.
- **12 Local-First Widgets** — Reorderable and individually toggleable inside NaphIsle Settings:
  - **Clock** — Local time (`Auto` / `12h` / `24h`) and saved world-clock cities.
  - **Now Playing** — Windows SMTC controls, **Cross-Source Media Switching** across open players, scrubbing, per-app WASAPI volume, and synced lyrics with local SQLite caching.
  - **Focus Timer** — Pomodoro, Zen mode (ambient white/pink/brown noise + optional screen dim/tint overlay), Quick Timer, Stopwatch, and completion chimes.
  - **Notes** — Auto-saving local scratchpad with checklists, pinning, and pop-out editor.
  - **Inbox** — Grouped notifications with live peek banners and local loopback `/notify` delivery.
  - **Clipboard** — Local history for text, links, images, and files with pinning, editing, and full-image preview/save.
  - **Volume Mixer** — Master rotary dial, output device switcher, and per-app Windows WASAPI audio sliders.
  - **Quick Controls** — Keep-Awake presets, display brightness, Wi-Fi/Bluetooth toggles, mic mute, lock/sleep/snip actions, and live screen color eyedropper.
  - **Weather** — Keyless Open-Meteo local forecast, 5-hour strip, `°C`/`°F` toggle, IP city auto-detect, and 15-minute SQLite caching.
  - **System Vitals** — On-demand CPU, RAM, network sparklines, battery status, and top processes with 2-step safe End Task.
  - **Coding Agents** — Live detection of active local dev tools (Claude Code, Cursor, Codex, Copilot, Windsurf, etc.) and local loopback hook bridge for interactive prompts.
  - **Files Shelf** — Bidirectional drag-and-drop for files and folders: drag in from Explorer/Desktop to hold, and drag directly back out via native Windows OLE (`CF_HDROP`) into Discord, Chrome, Slack, or Explorer.
- **Tiered Auto-Hide & Live Event Peeking** — Distinguishes `Visible`, `Maximized`, and `Fullscreen` windows per monitor, respects Windows Focus Assist / Do Not Disturb, pauses auto-retraction on hover, and pops down live hardware HUDs (Volume, Brightness, Bluetooth connect & headset battery, AC Power / Low Battery, Caps & Num Lock) plus natural camera/microphone privacy alerts with browser call-site detection (`Google Meet`, `Zoom`, `Microsoft Teams`, `Discord`, `Messenger`, `Slack`, etc.).
- **Global Toggle Shortcut** — Native Win32 `RegisterHotKey` shortcut (default `Alt+Shift+N`) expands or collapses NaphIsle from any window, even while auto-hidden, with a live key recorder and conflict status badge in Settings.
- **360Hz+ Fluid Motion, Crisp Fractional DPI & 0% Idle CPU** — Tuned VSync springs, settled sub-pixel transform demotion (`transform: none`) for sharp 125%–200% DirectWrite rendering, live DPI/resolution re-anchoring, paused off-screen CSS animations, and strictly on-demand telemetry polling.
- **100% Local-First & Private** — No accounts, no cloud sync, no API keys, no telemetry. All settings and SQLite data stay locally in `%LOCALAPPDATA%\NaphIsle`.

---

## Monorepo Structure

```text
NaphIsle/
├── packages/
│   ├── island-core/        # Shared TypeScript types, settings defaults, IslandBackendAdapter & MockIslandAdapter
│   └── island-ui/          # Shared liquid-spring IslandShell, idle-pill/peek policies, and all 12 widgets
├── apps/
│   ├── desktop/            # Tauri v2 Windows app (src-tauri/ Rust Win32/WinRT/WASAPI/SQLite + React windows)
│   └── web/                # Next.js 15 + Tailwind CSS v4 marketing site & interactive laptop simulator
├── docs/                   # Agent workflow & architecture docs
└── .scratch/               # Feature specs (v1, v1.1, v1.2, v1.3)
```

---

## Prerequisites

- **OS:** Windows 10 (1903+) or Windows 11 (x64)
- **Node.js:** 22+ with **pnpm** (`corepack enable`)
- **Rust:** Stable toolchain (`rustup`) with MSVC build tools (`Desktop development with C++`)
- **WebView2 Runtime:** Pre-installed on Windows 11 (and most Windows 10 machines)

---

## Getting Started

```powershell
# Install workspace dependencies
pnpm install

# Launch the Windows desktop app in dev mode
pnpm dev:desktop

# Launch the companion website & interactive simulator (http://localhost:3000)
pnpm dev:web
```

### Build & Verification

```powershell
# Typecheck all workspace packages
pnpm typecheck

# Run UI policy & idle-pill unit tests
node --test packages/island-ui/peek-policy.test.mjs

# Run Rust unit & integration tests
pnpm test:rust

# Run strict Rust clippy check
cargo clippy --manifest-path apps/desktop/src-tauri/Cargo.toml --all-targets -- -D warnings

# Build production Windows desktop executable & installers (NSIS / MSI)
pnpm build:desktop

# Build companion Next.js website
pnpm build:web
```

---

## Local Loopback Bridge (Coding Agents & `/notify`)

When running, NaphIsle exposes a localhost-only HTTP bridge (`127.0.0.1:<port>`, shown inside **Settings → Coding Agents**) so local tools and scripts can push prompts or notifications without cloud services:

- `POST /hook/claude` — Forward Claude Code notification/permission hooks to the island.
- `POST /notify` — Send local Inbox notifications (`{ "appName": "...", "title": "...", "body": "..." }`).

---

## License & Author

Copyright (c) 2026 **Naphier Awalie** · Released under the [NaphIsle Source-Available Personal Use License](LICENSE).

- **Allowed:** Free personal use, inspecting/auditing the code, building locally for personal use, and submitting Pull Requests to this repository.
- **Not allowed without written permission:** Copying and re-hosting the app or website, mirroring/redistributing binaries, rebranding, or commercial redistribution.

Created by **Naphier Awalie** · [GitHub](https://github.com/naphiertech) · [Portfolio](https://www.naphierawalie.tech/) · [LinkedIn](https://www.linkedin.com/in/naphier-awalie-0551983b5/)
