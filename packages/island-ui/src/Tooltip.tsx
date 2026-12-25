"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type TooltipSide = "top" | "bottom" | "left" | "right";

export interface TooltipProps {
  label: string | null | undefined;
  side?: TooltipSide;
  delayMs?: number;
  children: React.ReactElement;
}

/**
 * Lightweight, zero-layout-shift obsidian tooltip rendered into a portal so it
 * never clips inside `overflow-hidden` island shells or scroll containers.
 */
export function Tooltip({
  label,
  side = "top",
  delayMs = 180,
  children,
}: TooltipProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ x: number; y: number } | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => clearTimer, []);

  const show = () => {
    if (!label) return;
    clearTimer();
    timerRef.current = setTimeout(() => setOpen(true), delayMs);
  };

  const hide = () => {
    clearTimer();
    setOpen(false);
  };

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) {
      setCoords(null);
      return;
    }
    const r = triggerRef.current.getBoundingClientRect();
    const gap = 7;
    let x = r.left + r.width / 2;
    let y = r.top - gap;
    if (side === "bottom") {
      y = r.bottom + gap;
    } else if (side === "left") {
      x = r.left - gap;
      y = r.top + r.height / 2;
    } else if (side === "right") {
      x = r.right + gap;
      y = r.top + r.height / 2;
    }
    // Clamp softly within viewport so tooltips never clip off the edges of the 640x340 canvas
    const vw = typeof window !== "undefined" ? window.innerWidth : 640;
    const vh = typeof window !== "undefined" ? window.innerHeight : 340;
    x = Math.max(10, Math.min(vw - 10, x));
    y = Math.max(8, Math.min(vh - 8, y));
    setCoords({ x, y });
  }, [open, side, label]);

  const transform =
    side === "top"
      ? "translate(-50%, -100%)"
      : side === "bottom"
        ? "translate(-50%, 0%)"
        : side === "left"
          ? "translate(-100%, -50%)"
          : "translate(0%, -50%)";

  const childProps = children.props as {
    onMouseEnter?: (e: React.MouseEvent) => void;
    onMouseLeave?: (e: React.MouseEvent) => void;
    onFocus?: (e: React.FocusEvent) => void;
    onBlur?: (e: React.FocusEvent) => void;
    onPointerDown?: (e: React.PointerEvent) => void;
  };

  const cloned = React.cloneElement(
    children as React.ReactElement<Record<string, unknown>>,
    {
      ref: (node: HTMLElement | null) => {
        triggerRef.current = node;
      },
      onMouseEnter: (e: React.MouseEvent) => {
        childProps.onMouseEnter?.(e);
        show();
      },
      onMouseLeave: (e: React.MouseEvent) => {
        childProps.onMouseLeave?.(e);
        hide();
      },
      onFocus: (e: React.FocusEvent) => {
        childProps.onFocus?.(e);
        show();
      },
      onBlur: (e: React.FocusEvent) => {
        childProps.onBlur?.(e);
        hide();
      },
      onPointerDown: (e: React.PointerEvent) => {
        childProps.onPointerDown?.(e);
        hide();
      },
    }
  );

  return (
    <>
      {cloned}
      {open &&
        label &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="tooltip"
            style={{
              position: "fixed",
              left: coords.x,
              top: coords.y,
              transform,
              zIndex: 9999,
              pointerEvents: "none",
            }}
            className="max-w-[200px] truncate rounded-md border border-white/14 bg-[#141418]/96 px-2 py-0.5 text-[10.5px] font-medium tracking-[-0.01em] text-white/95 shadow-[0_6px_20px_rgba(0,0,0,0.6)]"
          >
            {label}
          </div>,
          document.body
        )}
    </>
  );
}
