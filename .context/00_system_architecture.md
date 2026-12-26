# 00 — System Architecture & Context Manifest

## 1. Project Profile
- **Product:** NaphIsle — Free, source-available Dynamic Island utility for Windows 10 & 11 plus companion marketing website with interactive simulator.
- **Archetype:** Full-Stack Desktop + Web Monorepo (Tauri v2 / Rust Win32-WinRT-WASAPI-SQLite backend + shared React/TypeScript UI packages + Next.js 15 App Router web app). *(Note: `scan_manifest.py` classifies the JS/TS workspaces as `FRONTEND-ONLY APPLICATION / SPA` across 122 active source files; `apps/desktop/src-tauri/` adds the native Rust + SQLite backend.)*
- **Lifecycle Phase:** `MATURE / BROWNFIELD` (branded Windows NSIS/MSI installer, first-launch welcome peek, on-demand update checker, GitHub Actions CI & draft release pipeline, 12 widgets, live HUDs, directional motion, native hotkey, live-synced tray, and local SQLite persistence implemented and test-verified).
- **License:** `LICENSE` — NaphIsle Source-Available Personal Use License (Copyright 2026 Naphier Awalie; free personal use & PRs allowed, re-hosting/cloning/redistribution prohibited).

## 2. Relative Directory Layout
```text
.
├── packages/
│   ├── island-core/src/        # types.ts, defaults.ts, adapter.ts, mock-adapter.ts, index.ts
│   └── island-ui/              # IslandShell.tsx, motion.ts, idle-pill.ts, peek-policy.ts, tokens.css, 12 widgets, peek-policy.test.mjs
├── apps/
│   ├── desktop/
│   │   ├── src/                # main.tsx, tauri-adapter.ts, settings/, preview/, zen/, styles.css
│   │   ├── public/             # naphisle-logo.png
│   │   └── src-tauri/          # tauri.conf.json, icons/ (app + NSIS/WiX BMPs), nsis/hooks.nsh, src/ (lib.rs + 19 Rust modules)
│   └── web/
│       ├── src/app/            # layout.tsx, page.tsx, download/, whats-new/, support/, privacy/, favicons
│       ├── src/lib/            # site.ts (PUBLISHED_RELEASE_VERSION cutover), release.ts, feedback-validation.ts
│       └── src/components/     # Navbar, HeroAsciiField, LaptopSimulator, FeatureScenes, EverydayGrid, Footer, BrandMark
├── .github/workflows/          # ci.yml (Windows CI gates), release.yml (matrix build + draft release)
├── scripts/                    # verify-release-version.mjs, sign-windows-artifact.ps1, Node verification tests
├── docs/agents/                # issue-tracker.md, triage-labels.md, domain.md
├── .scratch/                   # Local feature specs (ready-for-agent)
├── .context/                   # Dense architectural contracts (this directory)
└── graphify-out/               # Ignored AST knowledge graph, HTML viewer & Obsidian vault
```

## 3. Core Architectural Invariants
1. **Single Shared UI, Swappable Adapter:** `packages/island-ui` renders identically in desktop (`TauriIslandAdapter`) and web simulator (`MockIslandAdapter`) via `IslandBackendAdapter`.
2. **Strictly Local-First:** Zero accounts, zero telemetry, zero API keys. User data stays in `%LOCALAPPDATA%\NaphIsle` (`naphisle.db` + `settings.json`).
3. **Zero Idle CPU & Crisp Fractional DPI:** On-demand telemetry polling, cached monitor geometry in the 30ms hit-test loop, paused off-screen animations (`data-hidden="true"`), and `crispTransformTemplate` resetting settled transforms to `none`.
4. **Windows-Native Precision:** Direct Win32/WinRT/WASAPI/COM/OLE integration in Rust with zero Electron bloat and dedicated threads for blocking OS loops (`SetThreadExecutionState`, `DoDragDrop` STA, `RegisterHotKey`).

## 4. Context Contract Index
| File | Scope |
| --- | --- |
| `00_system_architecture.md` | Master manifest, archetype, layout, core invariants |
| `01_monorepo_boundaries.md` | Workspace graph, dependency direction, adapter split, licensing rules |
| `02_ui_design_tokens_and_motion.md` | CSS tokens, Solar icons, directional VSync springs, DPI sharpness rules |
| `03_component_hierarchy_and_state.md` | `IslandShell` state machine, pure policies, 12 widgets, Settings & web simulator |
| `04_rust_windows_backend_and_ipc.md` | Rust modules, Tauri commands/events, background loops, Win32/COM invariants |
| `05_local_sqlite_storage_and_settings.md` | SQLite WAL schema, `settings.json` upgrade rules, loopback-only network boundary |
| `99_icm_execution_protocol.md` | Verification gates, PowerShell 5.1 rules, surgical diff & graph resync workflow |
