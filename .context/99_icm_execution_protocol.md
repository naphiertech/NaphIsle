# 99 — ICM Execution, Verification & Maintenance Protocol

## 1. Shell & Environment Rules
- **OS & Shell:** Windows with **PowerShell 5.1** (`;` command chaining + `$LASTEXITCODE` checks; never assume `&&`, `||`, or POSIX flags like `rm -rf`/`grep`).
- **Running App Lock Guard:** Always stop any running desktop process before rebuilding `naphisle.exe`:
  ```powershell
  Stop-Process -Name naphisle -Force -ErrorAction SilentlyContinue
  ```
- **Next.js Dev Server Collision:** Stop any active `next dev` process before running `pnpm build:web` so `.next/` is not locked.

## 2. Mandatory Verification Gates
Run the relevant gates before claiming work complete:

| Gate | Command | Required Outcome |
| --- | --- | --- |
| Workspace Typecheck | `pnpm -r typecheck` | 4/4 packages pass (`tsc --noEmit`) |
| UI Pure Logic Tests | `node --test packages/island-ui/peek-policy.test.mjs` | All tests pass (peek policy, idle pill, motion, transform demotion) |
| Rust Lint | `cargo clippy --quiet --manifest-path apps/desktop/src-tauri/Cargo.toml --all-targets -- -D warnings` | 0 warnings |
| Rust Tests | `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml` | All unit & integration tests pass |
| Desktop Release Binary | `pnpm --filter @naphisle/desktop tauri build --no-bundle` | Clean `apps/desktop/src-tauri/target/release/naphisle.exe` |
| Web Production Build | `pnpm build:web` | Clean Next.js production compile |

## 3. Surgical Diff & Quality Guardrails
1. **Modify Only Requested Scope:** Never refactor unrelated widgets/modules or add speculative abstractions.
2. **Preserve Core Invariants:**
   - Never introduce permanent `translateZ(0)`, `contain: paint`, `filter: blur()`, or resting `scale()` on island surfaces.
   - Always pass `transformTemplate={crispTransformTemplate}` on animated island/settings wrappers.
   - Always add new nested settings sections to deep-merge lists in `lib.rs`, `SettingsApp.tsx`, and `mock-adapter.ts`, plus backwards-compatible Rust tests in `storage.rs`.
   - Never add polling to the 30ms hit-test loop or default idle loop that violates 0% idle CPU.
   - Never add `MIT` or `Open Source` labels (project is **Free & Source-Available** under `LICENSE`).
3. **Never Commit Build/Graph Artifacts:** Keep `node_modules/`, `.next/`, `dist/`, `out/`, `target/`, `graphify-out/`, and `.env*` ignored in `.gitignore`.

## 4. `.context/` & Graphify Maintenance
- **After adding/changing a subsystem:** Update the relevant `.context/0X_*.md` contract inline (keep each file `<=150` lines, dense tables/bullets, zero secrets/PII).
- **Refresh AST Knowledge Graph & Visual Exports:**
  ```powershell
  pnpm graph
  ```
  *(Runs `python -m graphify update .`, `export obsidian`, and `export html` into gitignored `graphify-out/`.)*
- **Symbol Graph (MCP):** Re-run `codebase-memory-mcp`'s `index_repository` after major structural refactors.
