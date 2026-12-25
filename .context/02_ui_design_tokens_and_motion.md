# 02 — UI Design Tokens, Icons & High-Refresh Motion

## 1. Visual Design Tokens
- **Island Surface (`packages/island-ui/src/tokens.css`):**
  - Default surface: `--island-bg: #0a0a0a`, `--island-fg: #f5f5f5`, accent semantic status colors (`#5dd879` green camera/charging/playing, `#ffb340` amber mic/focus/keep-awake/unread, `#6ea8fe` blue drop-zone/files/bluetooth, `#ff6b6b` low-battery/danger).
  - Bezel-flush notch geometry: `IslandShell` uses `flex` alignment (`items-start` top, `items-end` bottom) with `-1px` SVG `NotchEar` overlap; floating mode applies its `8px` edge inset via CSS padding (`pt-2`/`pb-2`/`pl-2`/`pr-2`), never permanent `translateY`.
  - Press feedback: `.ni-press` micro-scale on active; tabular digits (`tabular-nums`) on all clocks, timers, temps, and vitals counters.
- **Companion Website (`apps/web/src/app/globals.css`):**
  - Editorial monochrome palette (`bg-paper`, `bg-paper-2`, `bg-obsidian`, `text-ink`, `text-ink-2`, `text-muted`, `border-rule`) with `Plus Jakarta Sans` + `JetBrains Mono`.
  - Root horizontal scroll guard uses `overflow-x: clip` (never `overflow-x: hidden`, which breaks `position: sticky` in `FeatureScenes`).
- **Iconography Standard:**
  - Use `@solar-icons/react/bold-duotone` exclusively (Lucide was fully removed). Verify exported names before importing.

## 2. Motion Primitives (`packages/island-ui/src/motion.ts`)
| Symbol | Role | Key Physics |
| --- | --- | --- |
| `LIQUID_ISLAND_SPRING` | Shell resize & auto-hide slide | `stiffness: 440, damping: 34, mass: 0.76, restDelta: 0.35, restSpeed: 12` |
| `LIQUID_PILL_SPRING` | Closed pill HUDs, bars, city pill | `stiffness: 500, damping: 35, mass: 0.7, restDelta: 0.35, restSpeed: 12` |
| `WIDGET_SWITCH_SPRING` | Vertical directional widget slide | `stiffness: 430, damping: 36, mass: 0.72, restDelta: 0.35, restSpeed: 12` |
| `RAIL_CAPSULE_SPRING` | Gliding dot rail & Settings nav pill | `stiffness: 520, damping: 36, mass: 0.65, restDelta: 0.25, restSpeed: 12` |
| `WIDGET_DIRECTIONAL_VARIANTS` | Widget enter/exit (`direction`, `input`) | Pointer `±18px` spring; Keyboard `±8px` `90ms`/`75ms` quintic ease-out |
| `CLOCK_CITY_VARIANTS` | Clock hero city crossfade | `±8px` `170ms` enter / `110ms` exit |
| `SETTINGS_SECTION_VARIANTS` | Settings tab panel crossfade | `±10px` `170ms` enter / `110ms` exit |

## 3. Hard Performance & Fractional-DPI Invariants
1. **No Permanent GPU Layer Locks:** Never put `transform: translateZ(0)`, `contain: paint`, `filter: blur()`, or resting `scale()` on island text/icon containers. On Windows 125%–200% DPI WebView2, locked compositor textures cause bilinear blur.
2. **Settled Transform Demotion (`crispTransformTemplate`):** Every animated `motion.div` holding text/icons passes `transformTemplate={crispTransformTemplate}`, returning `"none"` once `|x| < 0.25 && |y| < 0.25` so Chromium returns to 1:1 DirectWrite rendering.
3. **Zero Idle CPU at 360Hz+:**
   - Tight `restDelta` (`0.25–0.35`) and `restSpeed` (`10–12`) terminate springs cleanly without tail-frame spinning.
   - Off-screen infinite CSS animations (`ni-eq-bar`, `ni-marquee-track`, `ni-shimmer-text`) pause automatically via `[data-hidden="true"]` in `tokens.css`.
   - Never animate CSS `width`/`height` on repeating indicators (dot rail uses GPU `layoutId` transform; close handle uses GPU `scaleX`).
4. **Reduced Motion & Interruptibility:** Desktop `main.tsx`, `settings/main.tsx`, and web `MotionProvider.tsx` wrap trees in `<MotionConfig reducedMotion="user">`. Pass live `custom` direction to both `<AnimatePresence>` and its child `<motion.div>` so mid-flight reversals stay accurate.
