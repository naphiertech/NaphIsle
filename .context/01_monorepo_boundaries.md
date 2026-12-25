# 01 — Monorepo Boundaries & Dependency Contracts

## 1. Workspace Topology (`pnpm-workspace.yaml`)
| Package | Path | Runtime | Role |
| --- | --- | --- | --- |
| `@naphisle/island-core` | `packages/island-core` | Isomorphic TS | Domain types, defaults, `IslandBackendAdapter` contract, `MockIslandAdapter` |
| `@naphisle/island-ui` | `packages/island-ui` | React 19 / Framer Motion | Shared `IslandShell`, pure UI policies, motion tokens, all 12 widgets |
| `@naphisle/desktop` | `apps/desktop` | Vite 6 + Tauri v2 (Rust) | Native Windows overlay (`index.html`), Settings, Preview, Zen windows |
| `@naphisle/web` | `apps/web` | Next.js 15 + Tailwind v4 | Marketing landing site, changelog, download/support/privacy pages, laptop simulator |

## 2. Strict Dependency Direction
```text
@naphisle/island-core  (zero React, zero Tauri, zero Next.js)
        ▲
        │
@naphisle/island-ui    (depends ONLY on island-core, React, framer-motion, @solar-icons/react)
      ▲   ▲
     ╱     ╲
@naphisle/desktop    @naphisle/web
```
- **Hard Rule — No Platform Leakage:** `packages/island-core` and `packages/island-ui` must never import `@tauri-apps/*` or `next/*`. Platform differences flow strictly through `IslandBackendAdapter` (`adapter.mode: "desktop" | "simulator"`).
- **CSS Scope Boundary:** Desktop global rules live in `apps/desktop/src/styles.css`; web editorial styles live in `apps/web/src/app/globals.css`; shared island utility classes (`.ni-*`) live in `packages/island-ui/src/tokens.css`. Never import web styles into desktop or vice versa.
- **No Unasked Dependencies:** Keep Rust (`apps/desktop/src-tauri/Cargo.toml`) on `windows = "0.58"` / `windows-core = "0.58"` + stdlib/Tauri core without adding redundant helper crates.

## 3. Multi-Window Desktop Entrypoints (`apps/desktop/vite.config.ts`)
| HTML Entry | React Root | Purpose |
| --- | --- | --- |
| `index.html` | `src/main.tsx` | Always-on-top transparent click-through island canvas (`640×340` logical) |
| `settings.html` | `src/settings/main.tsx` | 8-tab `NaphIsle Settings` window (`760×560`, min `640×480`) |
| `preview.html` | `src/preview/main.tsx` | Pop-out Lightbox / Clipboard Text / Note editor window |
| `zen-overlay.html` | `src/zen/main.tsx` | Fullscreen click-through screen dim & tint overlay for Zen Mode |

## 4. Branding & Licensing Boundary
- **License:** Root `LICENSE` (**NaphIsle Source-Available Personal Use License**), referenced by `apps/desktop/src-tauri/Cargo.toml` (`license-file = "../../../LICENSE"`).
- **Copy Invariant:** Label the app and site **Free & Source-Available** (never `MIT` or `Open Source`). Do not add premature `v1.x` version badges to UI copy until the first official Windows installer release is cut.
- **Icon Assets:** Minimal monochrome display-and-island logo lives at `apps/web/public/images/naphisle-logo.png`, `apps/desktop/public/naphisle-logo.png`, web favicons (`apps/web/src/app/{favicon.ico,icon.png,apple-icon.png}`), and 4x-supersampled desktop icons (`apps/desktop/src-tauri/icons/{32x32.png,128x128.png,icon.ico}`).
