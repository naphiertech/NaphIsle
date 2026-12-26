"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AltArrowLeftIcon as ChevronLeft,
  AltArrowRightIcon as ChevronRight,
  Pulse2Icon as Activity,
  AlarmIcon as Alarm,
  BellIcon as Bell,
  ClipboardListIcon as ClipboardList,
  CloudSunIcon as CloudSun,
  GlobalIcon as Globe,
  PowerIcon as Power,
  Tuning2Icon as Sliders,
  StarsIcon as Sparkles,
  NotesIcon as StickyNote,
} from "@solar-icons/react/bold-duotone";

const ITEMS = [
  {
    icon: Alarm,
    title: "Focus Timer & Zen Mode",
    body: "Pomodoro intervals, Stopwatch with laps, ambient noise, and a gentle screen-dim overlay for deep work.",
  },
  {
    icon: Power,
    title: "Quick Controls & Eyedropper",
    body: "Keep-Awake presets, display brightness, Wi-Fi/Bluetooth toggles, snip, lock, sleep, and live screen color picker.",
  },
  {
    icon: CloudSun,
    title: "Keyless Weather",
    body: "Local Open-Meteo forecast with 5-hour strip, °C/°F toggle, SQLite caching, and optional closed-pill temp.",
  },
  {
    icon: Activity,
    title: "System Vitals",
    body: "On-demand CPU, RAM, and network sparklines with top processes and 2-step safe End Task.",
  },
  {
    icon: ClipboardList,
    title: "Clipboard history",
    body: "Copy anything again in one click — text, links, full-resolution screenshots, and files.",
  },
  {
    icon: StickyNote,
    title: "Notes",
    body: "A scratchpad with interactive checklists that saves itself locally as you type.",
  },
  {
    icon: Globe,
    title: "World clock",
    body: "Your time and saved world cities, one click away in natural tabular digits.",
  },
  {
    icon: Sliders,
    title: "Volume Mixer",
    body: "Master rotary dial, output device switcher, and per-app Windows audio sliders.",
  },
  {
    icon: Bell,
    title: "Follows Windows",
    body: "Respects Focus Assist and Do Not Disturb so alerts never interrupt deep work.",
  },
];

export function EverydayGrid() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<(HTMLElement | null)[]>([]);
  const rafRef = useRef<number>(0);
  const settleTimerRef = useRef<number | null>(null);
  const pendingTargetRef = useRef<number | null>(null);
  const lastSettledRef = useRef<number>(0);

  const [activeSlide, setActiveSlide] = useState(0);
  const [liveStatus, setLiveStatus] = useState("");

  const computeNearestSlide = useCallback(() => {
    const track = trackRef.current;
    if (!track) return 0;
    const trackLeft = track.getBoundingClientRect().left;
    const padLeft = parseFloat(window.getComputedStyle(track).paddingLeft) || 0;
    const anchor = trackLeft + padLeft;

    let nearestIdx = 0;
    let bestDist = Infinity;
    slideRefs.current.forEach((slide, idx) => {
      if (!slide) return;
      const dist = Math.abs(slide.getBoundingClientRect().left - anchor);
      if (dist < bestDist) {
        bestDist = dist;
        nearestIdx = idx;
      }
    });
    return nearestIdx;
  }, []);

  const scrollToSlide = useCallback((targetIdx: number) => {
    const track = trackRef.current;
    const clamped = ((targetIdx % ITEMS.length) + ITEMS.length) % ITEMS.length;
    const slide = slideRefs.current[clamped];
    if (!track || !slide) return;

    pendingTargetRef.current = clamped;
    setActiveSlide(clamped);

    const trackRect = track.getBoundingClientRect();
    const padLeft = parseFloat(window.getComputedStyle(track).paddingLeft) || 0;
    const delta = slide.getBoundingClientRect().left - (trackRect.left + padLeft);

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    track.scrollBy({
      left: delta,
      behavior: prefersReduced ? "auto" : "smooth",
    });
  }, []);

  const stepSlide = useCallback(
    (delta: number) => {
      const base =
        pendingTargetRef.current !== null
          ? pendingTargetRef.current
          : activeSlide;
      scrollToSlide(base + delta);
    },
    [activeSlide, scrollToSlide]
  );

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const handleSettled = () => {
      const nearest =
        pendingTargetRef.current !== null
          ? pendingTargetRef.current
          : computeNearestSlide();
      pendingTargetRef.current = null;
      setActiveSlide(nearest);
      if (nearest !== lastSettledRef.current) {
        lastSettledRef.current = nearest;
        setLiveStatus(
          `Showing feature ${nearest + 1} of ${ITEMS.length}: ${ITEMS[nearest]!.title}`
        );
      }
    };

    const supportsScrollEnd = "onscrollend" in window;

    const onScroll = () => {
      if (pendingTargetRef.current === null) {
        if (!rafRef.current) {
          rafRef.current = window.requestAnimationFrame(() => {
            rafRef.current = 0;
            const nearest = computeNearestSlide();
            setActiveSlide((prev) => (prev === nearest ? prev : nearest));
          });
        }
      }

      if (!supportsScrollEnd) {
        if (settleTimerRef.current !== null) {
          window.clearTimeout(settleTimerRef.current);
        }
        settleTimerRef.current = window.setTimeout(handleSettled, 130);
      }
    };

    track.addEventListener("scroll", onScroll, { passive: true });
    if (supportsScrollEnd) {
      track.addEventListener("scrollend", handleSettled);
    }

    return () => {
      track.removeEventListener("scroll", onScroll);
      if (supportsScrollEnd) {
        track.removeEventListener("scrollend", handleSettled);
      }
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
    };
  }, [computeNearestSlide]);

  return (
    <section className="relative overflow-x-clip border-t border-rule bg-gradient-to-b from-paper via-paper-2 to-[#f7f8fa] py-12 sm:py-16 lg:py-28">
      {/* Subtle architectural orbital hairline behind the card matrix */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1200 720"
        fill="none"
        className="pointer-events-none absolute top-1/2 left-1/2 hidden h-[680px] w-[1240px] -translate-x-1/2 -translate-y-1/2 lg:block"
      >
        <ellipse
          cx="760"
          cy="360"
          rx="420"
          ry="290"
          transform="rotate(-11 760 360)"
          stroke="rgba(17, 18, 22, 0.07)"
          strokeWidth="1.15"
        />
      </svg>

      <div className="relative mx-auto max-w-[1320px] px-4 sm:px-8 lg:px-11">
        <div className="grid grid-cols-1 items-center gap-6 sm:gap-8 lg:grid-cols-[minmax(270px,340px)_minmax(0,1fr)] lg:gap-14">
          {/* Left editorial column */}
          <div className="flex flex-col items-start text-left">
            <div className="flex w-full items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-white px-3.5 py-1 text-[12px] font-medium text-ink-2 shadow-[var(--shadow-xs)]">
                <Sparkles className="h-3.5 w-3.5 text-ink" />
                <span>Features</span>
              </span>

              {/* Mobile / Tablet carousel step controls */}
              <div className="flex items-center gap-1.5 lg:hidden">
                <span className="mr-1 font-mono text-[12px] font-medium text-muted tabular-nums">
                  {activeSlide + 1} / {ITEMS.length}
                </span>
                <button
                  type="button"
                  aria-label="Previous feature"
                  onClick={() => stepSlide(-1)}
                  className="ni-press inline-flex h-9 w-9 items-center justify-center rounded-full border border-rule bg-white text-ink shadow-[var(--shadow-xs)] hover:border-[#c4c7d0]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next feature"
                  onClick={() => stepSlide(1)}
                  className="ni-press inline-flex h-9 w-9 items-center justify-center rounded-full border border-rule bg-white text-ink shadow-[var(--shadow-xs)] hover:border-[#c4c7d0]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <h2 className="mt-4 text-[28px] leading-[1.08] font-bold tracking-[-0.04em] text-ink sm:mt-5 sm:text-[38px] lg:mt-6 lg:text-[46px] lg:leading-[1.06]">
              And the everyday
              <span className="block font-semibold text-muted italic">
                things
              </span>
            </h2>

            <p className="mt-2.5 max-w-[340px] text-[14.5px] leading-[1.55] text-ink-2 sm:mt-3.5 lg:mt-5 lg:max-w-[300px] lg:text-[15.5px] lg:leading-[1.6]">
              Small tools. Big help. Everything you need to stay productive and
              focused on Windows.
            </p>

            <div
              aria-hidden="true"
              className="mt-7 hidden h-[1.5px] w-16 rounded-full bg-gradient-to-r from-ink via-ink/35 to-transparent lg:block"
            />
          </div>

          {/* Mobile / Tablet: Accessible horizontal scroll-snap carousel */}
          <div
            role="region"
            aria-roledescription="carousel"
            aria-label="Everyday Windows features"
            className="min-w-0 lg:hidden"
          >
            <div
              ref={trackRef}
              tabIndex={0}
              role="group"
              aria-label="Feature slides"
              style={{ scrollPaddingInline: "1rem" }}
              className="ni-hscroll-strip -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:-mx-8 sm:px-8"
            >
              {ITEMS.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <article
                    key={item.title}
                    ref={(el) => {
                      slideRefs.current[idx] = el;
                    }}
                    role="group"
                    aria-roledescription="slide"
                    aria-label={`${idx + 1} of ${ITEMS.length}`}
                    className="flex w-[80%] max-w-[300px] shrink-0 snap-start flex-col rounded-[18px] border border-rule bg-white/96 p-4 shadow-[var(--shadow-card)] sm:w-[44%] sm:p-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-rule bg-paper text-ink shadow-[var(--shadow-xs)]">
                        <Icon className="h-[18px] w-[18px]" />
                      </div>
                      <span className="font-mono text-[11px] font-medium text-muted/80 tabular-nums">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                    </div>
                    <h3 className="mt-3.5 text-[15px] font-semibold tracking-[-0.02em] text-ink">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-[13.5px] leading-[1.55] text-muted">
                      {item.body}
                    </p>
                  </article>
                );
              })}
            </div>

            <p className="sr-only" role="status" aria-live="polite">
              {liveStatus}
            </p>

            {/* Accessible slide marker pills (non-color active shape + >=24px hit targets) */}
            <nav
              aria-label="Choose a feature slide"
              className="mt-2.5 flex items-center justify-center gap-0.5"
            >
              {ITEMS.map((item, idx) => {
                const active = idx === activeSlide;
                return (
                  <button
                    key={item.title}
                    type="button"
                    aria-label={`Go to slide ${idx + 1}: ${item.title}`}
                    aria-current={active ? "true" : undefined}
                    onClick={() => scrollToSlide(idx)}
                    className="flex h-7 min-w-[24px] items-center justify-center rounded-full px-1"
                  >
                    <span
                      className={`block h-1.5 rounded-full transition-all duration-200 ${
                        active ? "w-5 bg-obsidian" : "w-1.5 bg-black/22"
                      }`}
                    />
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Desktop (>=1024px): Unchanged 3x3 tactile card matrix */}
          <div className="hidden gap-4 lg:grid lg:grid-cols-2 xl:grid-cols-3">
            {ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.title}
                  className="group flex flex-col rounded-[20px] border border-rule bg-white/94 p-5 shadow-[var(--shadow-card)] backdrop-blur-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#cfd2da] hover:bg-white hover:shadow-[var(--shadow-elevated)]"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-rule bg-paper text-ink shadow-[var(--shadow-xs)] transition-colors duration-200 group-hover:bg-white">
                    <Icon className="h-[18px] w-[18px]" />
                  </div>
                  <h3 className="mt-4 text-[15px] font-semibold tracking-[-0.02em] text-ink">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-[13.5px] leading-[1.55] text-muted">
                    {item.body}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
