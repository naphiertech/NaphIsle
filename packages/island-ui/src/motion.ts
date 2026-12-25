import type { Transition } from "framer-motion";

/**
 * High-framerate (60-120fps) GPU-friendly liquid spring physics.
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
      ease: [0.22, 1, 0.36, 1] as const,
    },
  },
  exit: {
    opacity: 0,
    y: -3,
    transition: {
      duration: 0.12,
      ease: [0.22, 1, 0.36, 1] as const,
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
    transition: { duration: 0.12, ease: [0.22, 1, 0.36, 1] as const },
  },
};
