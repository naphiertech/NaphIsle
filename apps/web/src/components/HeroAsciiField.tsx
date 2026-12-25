"use client";

import React, { useEffect, useRef } from "react";

// Refined architectural glyph ramp (lightest -> densest) for subtle light-paper depth
const GLYPHS = "   .·:-=+*#%@";

export function HeroAsciiField() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    let isVisible = true;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let pointerX = -9999;
    let pointerY = -9999;
    let pointerStrength = 0;

    const cellW = 14;
    const cellH = 18;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      width = parent.clientWidth;
      height = parent.clientHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = '500 11px var(--font-jetbrains), "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
    };

    const drawFrame = (timeSec: number) => {
      if (width === 0 || height === 0) return;
      ctx.clearRect(0, 0, width, height);

      const cols = Math.ceil(width / cellW);
      const rows = Math.ceil(height / cellH);
      const cx = width * 0.5;
      const cy = Math.min(height * 0.24, 210);
      const clearRx = Math.min(width * 0.36, 440);
      const clearRy = 175;

      // Smoothly decay pointer ripple when idle
      pointerStrength *= 0.94;

      for (let r = 0; r < rows; r++) {
        const y = r * cellH + cellH * 0.5;
        // Fade gently near top and dissolve smoothly into #fafafa near bottom
        const normY = y / height;
        const vFade =
          Math.min(1, y / 70) *
          Math.max(0, 1 - Math.max(0, (normY - 0.52) / 0.48));
        if (vFade <= 0.02) continue;

        for (let c = 0; c < cols; c++) {
          const x = c * cellW + cellW * 0.5;

          // Center editorial safe-zone mask so headline & CTA stay razor-sharp
          const dx = (x - cx) / clearRx;
          const dy = (y - cy) / clearRy;
          const distCenter = Math.sqrt(dx * dx + dy * dy);
          const centerMask = Math.max(0, Math.min(1, (distCenter - 0.58) / 0.65));
          if (centerMask <= 0.02) continue;

          // Soft horizontal edge fade
          const hFade = Math.min(1, Math.min(x, width - x) / 64);

          // Multi-octave liquid wave / topographic contour field
          const nx = x * 0.0046;
          const ny = y * 0.0052;
          const w1 = Math.sin(nx * 2.1 + timeSec * 0.55 + Math.cos(ny * 1.8 - timeSec * 0.35));
          const w2 = Math.cos(nx * 1.4 - ny * 2.3 + timeSec * 0.42);
          const w3 = Math.sin((nx + ny) * 1.65 - timeSec * 0.28);
          let field = (w1 * 0.45 + w2 * 0.35 + w3 * 0.2 + 1) * 0.5;

          // Sculpt subtle contour bands (topographic plotter look)
          const contour = Math.abs(((field * 4.5) % 1) - 0.5) * 2;
          field = field * 0.58 + (1 - contour) * 0.42;

          // Subtle interactive liquid ripple near pointer
          if (pointerStrength > 0.01) {
            const pdx = x - pointerX;
            const pdy = y - pointerY;
            const pDist = Math.sqrt(pdx * pdx + pdy * pdy);
            if (pDist < 190) {
              const ripple =
                Math.sin(pDist * 0.065 - timeSec * 4.2) *
                (1 - pDist / 190) *
                pointerStrength;
              field = Math.max(0, Math.min(1, field + ripple * 0.35));
            }
          }

          const gIdx = Math.min(
            GLYPHS.length - 1,
            Math.max(0, Math.floor(field * GLYPHS.length))
          );
          const ch = GLYPHS[gIdx];
          if (!ch || ch === " ") continue;

          const alpha =
            (0.035 + field * 0.135) * centerMask * vFade * hFade;
          if (alpha < 0.014) continue;

          ctx.fillStyle = `rgba(17, 18, 22, ${alpha.toFixed(3)})`;
          ctx.fillText(ch, x, y);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom
      ) {
        pointerX = e.clientX - rect.left;
        pointerY = e.clientY - rect.top;
        pointerStrength = 1;
      }
    };

    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.01 }
    );
    io.observe(canvas);

    resize();
    drawFrame(0);

    if (!prefersReduced) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      let lastRender = 0;
      const start = performance.now();
      const loop = (now: number) => {
        rafId = requestAnimationFrame(loop);
        // Cap at ~28fps for silky slow motion with minimal CPU overhead
        if (!isVisible || now - lastRender < 36) return;
        lastRender = now;
        drawFrame((now - start) / 1000);
      };
      rafId = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 select-none"
    />
  );
}
