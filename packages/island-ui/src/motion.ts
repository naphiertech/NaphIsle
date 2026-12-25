import type { Transition } from "framer-motion";

/**
 * High-framerate (60-360Hz+) GPU-friendly liquid spring physics.
 * Avoids heavy software-composited filter: blur() and fractional scale() on
 * transparent WebView2 surfaces so text/icons stay razor-sharp at 125%/150%/175% DPI.
 */
export const LIQUID_ISLAND_SPRING: Transition = {
  type: "spring",
  stiffness: 440,
  damping: 34,
  mass: 0.76,
  restDelta: 0.35,
  restSpeed: 12,
};

export const LIQUID_PILL_SPRING: Transition = {
  type: "spring",
  stiffness: 500,
  damping: 35,
  mass: 0.7,
  restDelta: 0.35,
  restSpeed: 12,
};

export const LIQUID_GENTLE_SPRING: Transition = {
  type: "spring",
  stiffness: 340,
  damping: 30,
  mass: 0.88,
  restDelta: 0.35,
  restSpeed: 10,
};

/** Critically damped directional slide spring for widget section switches. */
export const WIDGET_SWITCH_SPRING: Transition = {
  type: "spring",
  stiffness: 430,
  damping: 36,
  mass: 0.72,
  restDelta: 0.35,
  restSpeed: 12,
};

/** Snappy spring for gliding dot-rail and sidebar active indicators. */
export const RAIL_CAPSULE_SPRING: Transition = {
  type: "spring",
  stiffness: 520,
  damping: 36,
  mass: 0.65,
  restDelta: 0.25,
  restSpeed: 12,
};

export const EASE_OUT_QUINT = [0.22, 1, 0.36, 1] as const;

export interface WidgetSlideCustom {
  direction: -1 | 1;
  input: "pointer" | "keyboard";
}

/**
 * Computes vertical travel direction (+1 = moving down the rail, -1 = moving up)
 * while respecting explicit wheel/arrow wrap-around intent.
 */
export function computeWidgetSlideDirection(
  prevIndex: number,
  nextIndex: number,
  total: number,
  explicitDir?: -1 | 1
): -1 | 1 {
  if (explicitDir === 1 || explicitDir === -1) {
    return explicitDir;
  }
  if (prevIndex < 0 || nextIndex < 0 || prevIndex === nextIndex || total <= 1) {
    return 1;
  }
  return nextIndex > prevIndex ? 1 : -1;
}

/**
 * Demotes Framer Motion's GPU compositor layer back to `transform: none` once
 * translation settles near (0, 0), preventing Chromium/WebView2 from locking a
 * bilinearly blurred subpixel texture at fractional Windows DPI scales.
 */
export function crispTransformTemplate(
  latest: { x?: string | number; y?: string | number },
  generated: string
): string {
  const nx =
    typeof latest.x === "number"
      ? latest.x
      : Number.parseFloat(String(latest.x ?? 0)) || 0;
  const ny =
    typeof latest.y === "number"
      ? latest.y
      : Number.parseFloat(String(latest.y ?? 0)) || 0;
  if (Math.abs(nx) < 0.25 && Math.abs(ny) < 0.25) {
    return "none";
  }
  return generated;
}

export const WIDGET_DIRECTIONAL_VARIANTS = {
  initial: (custom: WidgetSlideCustom = { direction: 1, input: "pointer" }) => ({
    opacity: 0,
    y: custom.direction * (custom.input === "keyboard" ? 8 : 18),
  }),
  animate: (custom: WidgetSlideCustom = { direction: 1, input: "pointer" }) => ({
    opacity: 1,
    y: 0,
    transition:
      custom.input === "keyboard"
        ? {
            duration: 0.09,
            ease: EASE_OUT_QUINT,
          }
        : {
            y: WIDGET_SWITCH_SPRING,
            opacity: {
              duration: 0.16,
              ease: EASE_OUT_QUINT,
            },
          },
  }),
  exit: (custom: WidgetSlideCustom = { direction: 1, input: "pointer" }) => ({
    opacity: 0,
    y: -custom.direction * (custom.input === "keyboard" ? 6 : 14),
    transition: {
      duration: custom.input === "keyboard" ? 0.075 : 0.14,
      ease: EASE_OUT_QUINT,
    },
  }),
};

export const CLOCK_CITY_VARIANTS = {
  initial: (direction: -1 | 1 = 1) => ({
    opacity: 0,
    y: direction * 8,
  }),
  animate: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.17,
      ease: EASE_OUT_QUINT,
    },
  },
  exit: (direction: -1 | 1 = 1) => ({
    opacity: 0,
    y: -direction * 6,
    transition: {
      duration: 0.11,
      ease: EASE_OUT_QUINT,
    },
  }),
};

export const SETTINGS_SECTION_VARIANTS = {
  initial: (direction: -1 | 1 = 1) => ({
    opacity: 0,
    y: direction * 10,
  }),
  animate: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.17,
      ease: EASE_OUT_QUINT,
    },
  },
  exit: (direction: -1 | 1 = 1) => ({
    opacity: 0,
    y: -direction * 6,
    transition: {
      duration: 0.11,
      ease: EASE_OUT_QUINT,
    },
  }),
};

export const WIDGET_MORPH_VARIANTS = {
  initial: {
    opacity: 0,
    y: 4,
  },
  animate: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.18,
      ease: EASE_OUT_QUINT,
    },
  },
  exit: {
    opacity: 0,
    y: -3,
    transition: {
      duration: 0.12,
      ease: EASE_OUT_QUINT,
    },
  },
};

export const BANNER_PEEK_VARIANTS = {
  initial: {
    opacity: 0,
    y: -3,
  },
  animate: {
    opacity: 1,
    y: 0,
    transition: LIQUID_PILL_SPRING,
  },
  exit: {
    opacity: 0,
    y: -2,
    transition: { duration: 0.12, ease: EASE_OUT_QUINT },
  },
};
