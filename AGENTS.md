# NaphIsle

Free, source-available Windows Dynamic Island desktop utility (Tauri v2 + Rust Win32/WinRT/WASAPI/SQLite + React/TypeScript) and companion marketing website with interactive simulator (Next.js 15 + Tailwind CSS v4).

## Agent skills

### Issue tracker

Issues and specs live as local markdown files under `.scratch/<feature-slug>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` and `docs/adr/` at the repo root). See `docs/agents/domain.md`.

### Architectural context & knowledge graph

Read `.context/00_system_architecture.md` first for workspace boundaries, motion/DPI invariants, Rust IPC cadences, and SQLite/settings contracts before making cross-cutting changes. Refresh the local AST graph & visual exports via `pnpm graph` (outputs to gitignored `graphify-out/`).
