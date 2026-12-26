"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
} from "framer-motion";
import {
  AltArrowLeftIcon as ChevronLeft,
  AltArrowRightIcon as ChevronRight,
  PauseIcon as Pause,
  PlayIcon as Play,
  StarsIcon as Sparkles,
} from "@solar-icons/react/bold-duotone";
import { LIQUID_ISLAND_SPRING, LIQUID_PILL_SPRING } from "@bezell/island-ui";

function ScenePauseButton({
  paused,
  onToggle,
}: {
  paused: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={paused ? "Play the scene" : "Pause the scene"}
      onClick={onToggle}
      className="ni-press absolute right-3 bottom-3 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-rule bg-white/94 text-ink shadow-[var(--shadow-xs)] backdrop-blur transition-[transform,background-color] duration-150 ease-out hover:bg-white active:scale-[0.95] lg:right-4 lg:bottom-4 lg:h-9 lg:w-9"
    >
      {paused ? (
        <Play className="ml-0.5 h-3.5 w-3.5" />
      ) : (
        <Pause className="h-3.5 w-3.5" />
      )}
    </button>
  );
}

function SceneOnlyWidgetsYouUse() {
  const prefersReduced = useReducedMotion();
  const [paused, setPaused] = useState(Boolean(prefersReduced));
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => setStep((s) => (s + 1) % 3), 2200);
    return () => clearInterval(id);
  }, [paused]);

  const widgets = [
    { name: "Now Playing", enabled: true },
    { name: "Quick Controls", enabled: step !== 1 },
    { name: "Weather", enabled: true },
    { name: "System Vitals", enabled: step === 2 },
  ];

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center px-4 pt-3 pb-10 sm:p-6 lg:p-10">
      <div className="w-full max-w-[292px] space-y-1.5 rounded-[18px] border border-white/10 bg-obsidian p-3 text-white shadow-[var(--shadow-elevated)] sm:max-w-[320px] sm:space-y-2 sm:rounded-[20px] sm:p-4">
        <div className="mb-1 flex items-center justify-between px-1 text-[11px] font-medium text-white/55">
          <span>Active Island Widgets</span>
          <span className="font-mono tabular-nums">
            {widgets.filter((w) => w.enabled).length} / 12
          </span>
        </div>
        {widgets.map((w) => (
          <div
            key={w.name}
            className="flex items-center justify-between rounded-lg bg-white/[0.06] px-3 py-1.5 text-[12.5px] sm:py-2 sm:text-[13px]"
          >
            <span
              className={w.enabled ? "font-medium text-white" : "text-white/45"}
            >
              {w.name}
            </span>
            <motion.span
              animate={{
                backgroundColor: w.enabled
                  ? "#5dd879"
                  : "rgba(255,255,255,0.16)",
              }}
              transition={LIQUID_PILL_SPRING}
              className="flex h-4 w-7 items-center rounded-full p-0.5"
            >
              <motion.span
                animate={{ x: w.enabled ? 12 : 0 }}
                transition={LIQUID_PILL_SPRING}
                className="h-3 w-3 rounded-full bg-white"
              />
            </motion.span>
          </div>
        ))}
      </div>
      <ScenePauseButton paused={paused} onToggle={() => setPaused((p) => !p)} />
    </div>
  );
}

function SceneStaysOutOfTheWay() {
  const prefersReduced = useReducedMotion();
  const [paused, setPaused] = useState(Boolean(prefersReduced));
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => setFullscreen((f) => !f), 2400);
    return () => clearInterval(id);
  }, [paused]);

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-between px-5 pb-6 sm:px-8 sm:pb-10 lg:px-10 lg:pb-12">
      <motion.div
        animate={{
          y: fullscreen ? -30 : 0,
          opacity: fullscreen ? 0.2 : 1,
          width: fullscreen ? 104 : 186,
        }}
        transition={LIQUID_ISLAND_SPRING}
        className="flex h-8 items-center justify-center rounded-b-2xl bg-obsidian text-[11px] font-medium text-white/85 shadow-[var(--shadow-card)]"
      >
        {fullscreen ? "" : "18:45 · 17°"}
      </motion.div>

      <motion.div
        animate={{
          scale: fullscreen ? 1.03 : 0.94,
          backgroundColor: fullscreen ? "#121317" : "#ffffff",
          color: fullscreen ? "#f5f5f5" : "#111216",
        }}
        transition={LIQUID_ISLAND_SPRING}
        className="flex h-32 w-full max-w-[310px] flex-col items-center justify-center rounded-2xl border border-rule p-4 text-center shadow-[var(--shadow-card)] sm:h-40 sm:max-w-[340px] sm:p-5 lg:h-44 lg:max-w-[360px]"
      >
        <span className="text-[13.5px] font-semibold tracking-[-0.015em] sm:text-[14px]">
          {fullscreen ? "Full-screen app active" : "Desktop browser & tabs"}
        </span>
        <span className="mt-1 max-w-[260px] text-[12px] leading-relaxed opacity-75 sm:mt-1.5 sm:text-[12.5px]">
          {fullscreen
            ? "Island retracts cleanly into the top bezel until you dwell at center edge."
            : "100% click-through everywhere outside the visible pill at 60–120fps."}
        </span>
      </motion.div>

      <ScenePauseButton paused={paused} onToggle={() => setPaused((p) => !p)} />
    </div>
  );
}

function SceneMakesItselfAtHome() {
  const prefersReduced = useReducedMotion();
  const [paused, setPaused] = useState(Boolean(prefersReduced));
  const [mode, setMode] = useState(0);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => setMode((m) => (m + 1) % 3), 2300);
    return () => clearInterval(id);
  }, [paused]);

  const presets = [
    { label: "Top Bezel Notch", radius: "0 0 20px 20px", bg: "#0a0a0c", y: 0 },
    { label: "Floating Pill", radius: "999px", bg: "#141923", y: 24 },
    { label: "Deep Forest Tint", radius: "999px", bg: "#111c17", y: 24 },
  ];
  const current = presets[mode]!;

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-start px-5 sm:px-8 lg:px-10">
      <motion.div
        animate={{
          y: current.y,
          backgroundColor: current.bg,
          borderRadius: current.radius,
        }}
        transition={LIQUID_ISLAND_SPRING}
        className="flex h-11 w-56 items-center justify-center text-[13px] font-medium text-white shadow-[var(--shadow-elevated)] sm:w-60"
      >
        <AnimatePresence mode="wait">
          <motion.span
            key={current.label}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
          >
            {current.label}
          </motion.span>
        </AnimatePresence>
      </motion.div>

      <div className="mt-auto mb-5 flex flex-col items-center gap-2 sm:mb-10 sm:gap-3 lg:mb-14">
        <div className="flex items-center gap-1.5">
          {presets.map((p, idx) => (
            <button
              key={p.label}
              type="button"
              aria-label={p.label}
              onClick={() => setMode(idx)}
              className="flex h-8 w-8 items-center justify-center rounded-full"
            >
              <span
                className="h-5 w-5 rounded-full border border-black/15 transition-transform"
                style={{
                  backgroundColor: p.bg,
                  transform: idx === mode ? "scale(1.2)" : "scale(1)",
                }}
              />
            </button>
          ))}
        </div>
        <span className="text-[12px] text-muted sm:text-[12.5px]">
          Top, bottom, left, or right edge · any display
        </span>
      </div>

      <ScenePauseButton paused={paused} onToggle={() => setPaused((p) => !p)} />
    </div>
  );
}

function SceneLiveHuds() {
  const prefersReduced = useReducedMotion();
  const [paused, setPaused] = useState(Boolean(prefersReduced));
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => setStep((s) => (s + 1) % 4), 2200);
    return () => clearInterval(id);
  }, [paused]);

  const huds = [
    { left: "Sony WH-1000XM5", right: "88%", accent: "#6ea8fe" },
    { left: "Charging", right: "84%", accent: "#5dd879" },
    { left: "Caps Lock", right: "ON", accent: "#f5f5f5" },
    { left: "#2DD4BF", right: "Copied", accent: "#2dd4bf" },
  ];
  const cur = huds[step]!;

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center gap-4 p-4 sm:gap-5 sm:p-6 lg:p-10">
      <motion.div
        layout
        transition={LIQUID_ISLAND_SPRING}
        className="flex h-12 w-64 items-center justify-between rounded-full bg-obsidian px-5 text-white shadow-[var(--shadow-elevated)] sm:w-72"
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={cur.left}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -5 }}
            transition={{ duration: 0.14 }}
            className="flex w-full items-center justify-between text-[13px]"
          >
            <span className="flex items-center gap-2.5 font-semibold">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: cur.accent }}
              />
              {cur.left}
            </span>
            <span className="font-medium text-white/70 tabular-nums">
              {cur.right}
            </span>
          </motion.div>
        </AnimatePresence>
      </motion.div>

      {/* Accessible >=28x28 hit targets around visual dots */}
      <div className="flex items-center gap-0.5">
        {huds.map((h, i) => (
          <button
            key={h.left}
            type="button"
            aria-label={`Show ${h.left} HUD`}
            onClick={() => setStep(i)}
            className="flex h-7 min-w-[28px] items-center justify-center rounded-full px-1"
          >
            <span
              className={`block h-1.5 rounded-full transition-all duration-200 ${
                i === step ? "w-5 bg-ink" : "w-1.5 bg-black/25"
              }`}
            />
          </button>
        ))}
      </div>

      <ScenePauseButton paused={paused} onToggle={() => setPaused((p) => !p)} />
    </div>
  );
}

const SCENES = [
  {
    number: "01",
    shortLabel: "Widgets",
    title: "Only the widgets you use",
    body: "Enable, disable, and reorder any of the 12 widgets in Settings so the island stays focused on the tools you actually reach for.",
    Scene: SceneOnlyWidgetsYouUse,
  },
  {
    number: "02",
    shortLabel: "Auto-hide",
    title: "Stays out of the way",
    body: "A fixed transparent canvas keeps browser tabs clickable at 60–120fps and retracts cleanly whenever full-screen apps run.",
    Scene: SceneStaysOutOfTheWay,
  },
  {
    number: "03",
    shortLabel: "Docking",
    title: "Makes itself at home",
    body: "Dock as a bezel-sealed notch or floating pill on any screen edge and any monitor, tinted to match your wallpaper and desktop setup.",
    Scene: SceneMakesItselfAtHome,
  },
  {
    number: "04",
    shortLabel: "HUDs",
    title: "Live Windows hardware HUDs",
    body: "Transient closed-pill alerts for Bluetooth headphones, AC charging, display brightness, Caps Lock, and screen eyedropper color picks.",
    Scene: SceneLiveHuds,
  },
];

export function FeatureScenes() {
  const tabsId = useId();
  const runwayRef = useRef<HTMLDivElement | null>(null);
  const mobileTabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const touchStartXRef = useRef<number | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [mobileIndex, setMobileIndex] = useState(0);
  const [progress, setProgress] = useState(0);

  const { scrollYProgress } = useScroll({
    target: runwayRef,
    offset: ["start start", "end end"],
  });

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    const clamped = Math.max(0, Math.min(1, latest));
    setProgress(clamped);
    const nextIdx = Math.min(
      SCENES.length - 1,
      Math.max(0, Math.floor(clamped * SCENES.length * 0.9999))
    );
    setActiveIndex((prev) => (prev === nextIdx ? prev : nextIdx));
  });

  const scrollToScene = (idx: number) => {
    setActiveIndex(idx);
    const el = runwayRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const sectionTop = window.scrollY + rect.top;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    const targetProgress = (idx + 0.12) / SCENES.length;
    window.scrollTo({
      top: sectionTop + scrollable * targetProgress,
      behavior: "smooth",
    });
  };

  const selectMobileScene = (nextIdx: number, focusTab = false) => {
    const wrapped = ((nextIdx % SCENES.length) + SCENES.length) % SCENES.length;
    setMobileIndex(wrapped);
    const btn = mobileTabRefs.current[wrapped];
    if (btn) {
      btn.scrollIntoView({ block: "nearest", inline: "nearest" });
      if (focusTab) btn.focus();
    }
  };

  const handleMobileTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      selectMobileScene(idx + 1, true);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      selectMobileScene(idx - 1, true);
    } else if (e.key === "Home") {
      e.preventDefault();
      selectMobileScene(0, true);
    } else if (e.key === "End") {
      e.preventDefault();
      selectMobileScene(SCENES.length - 1, true);
    }
  };

  const ActiveScene = SCENES[activeIndex]!.Scene;
  const activeMobileScene = SCENES[mobileIndex]!;
  const ActiveMobileSceneComponent = activeMobileScene.Scene;

  return (
    <section id="features" className="border-t border-rule bg-paper">
      {/* Editorial Section Header (balanced 2-line wrap, zero orphan word) */}
      <div className="mx-auto max-w-[1320px] px-4 pt-12 pb-6 text-center sm:px-8 sm:pt-16 sm:pb-8 lg:px-11 lg:pt-24 lg:pb-12">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-white px-3.5 py-1 text-[12px] font-medium text-ink-2 shadow-[var(--shadow-xs)]">
          <Sparkles className="h-3.5 w-3.5 text-ink" />
          <span>Widgets</span>
        </span>

        <h2 className="mx-auto mt-4 max-w-[680px] text-balance text-[28px] leading-[1.1] font-bold tracking-[-0.04em] text-ink sm:mt-5 sm:text-[38px] lg:text-[46px] lg:leading-[1.08]">
          Smart tools, right where{" "}
          <span className="font-semibold text-muted italic">
            you need them
          </span>
        </h2>

        <p className="mx-auto mt-2.5 max-w-[520px] text-[14.5px] leading-relaxed text-ink-2 sm:mt-3.5 sm:text-[16px] lg:text-[17px]">
          Four quiet Windows behaviors built into the island so your workflow
          stays calm and unobstructed.
        </p>
      </div>

      {/* Desktop: Sticky Pinned-Chapters Scroll Storytelling */}
      <div ref={runwayRef} className="relative hidden lg:block lg:h-[310vh]">
        <div className="sticky top-16 flex h-[calc(100vh-4rem)] items-center">
          <div className="mx-auto grid w-full max-w-[1320px] grid-cols-12 items-center gap-12 px-11">
            {/* Left: Interactive Chapter List with Live Progress Rail */}
            <div className="col-span-5 flex flex-col gap-3">
              {SCENES.map((scene, idx) => {
                const isActive = idx === activeIndex;
                const sliceStart = idx / SCENES.length;
                const sliceSpan = 1 / SCENES.length;
                const localFill = Math.max(
                  0,
                  Math.min(1, (progress - sliceStart) / sliceSpan)
                );

                return (
                  <button
                    key={scene.title}
                    type="button"
                    onClick={() => scrollToScene(idx)}
                    className={`group relative flex w-full items-start gap-4 rounded-[20px] border p-4 text-left transition-all duration-200 ${
                      isActive
                        ? "border-rule bg-white shadow-[var(--shadow-card)]"
                        : "border-transparent bg-transparent hover:bg-black/[0.025]"
                    }`}
                  >
                    {/* Vertical progress track */}
                    <div className="mt-1 h-12 w-[2.5px] shrink-0 overflow-hidden rounded-full bg-black/[0.08]">
                      <div
                        className="w-full rounded-full bg-obsidian transition-[height] duration-150"
                        style={{
                          height: isActive
                            ? `${Math.max(18, Math.round(localFill * 100))}%`
                            : idx < activeIndex
                              ? "100%"
                              : "0%",
                        }}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono text-[11.5px] font-semibold ${
                            isActive ? "text-ink" : "text-muted"
                          }`}
                        >
                          {scene.number}
                        </span>
                        <h3
                          className={`text-[16.5px] font-bold tracking-[-0.02em] transition-colors ${
                            isActive
                              ? "text-ink"
                              : "text-ink-2 group-hover:text-ink"
                          }`}
                        >
                          {scene.title}
                        </h3>
                      </div>

                      <p
                        className={`mt-1.5 text-[13.5px] leading-[1.58] transition-colors ${
                          isActive ? "text-ink-2" : "text-muted"
                        }`}
                      >
                        {scene.body}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right: Pinned Studio Visual Stage (smooth overlap crossfade, zero blank flash) */}
            <div className="col-span-7">
              <div className="relative h-[460px] w-full overflow-hidden rounded-[28px] border border-rule bg-gradient-to-br from-paper-2 via-[#f7f8fa] to-[#eef0f4] shadow-[var(--shadow-elevated)]">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.div
                    key={SCENES[activeIndex]!.number}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full w-full"
                  >
                    <ActiveScene />
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tablet / Mobile (<1024px): Single Interactive Studio Stage + 01-04 Segmented Tabs */}
      <div className="mx-auto max-w-[680px] px-4 pb-12 sm:px-8 sm:pb-16 lg:hidden">
        {/* 4-column equal segmented chapter tablist (all 4 chapters visible at once, zero clipping) */}
        <div
          role="tablist"
          aria-label="Bezell core behaviors"
          className="mb-3 grid grid-cols-4 gap-1 rounded-[18px] border border-rule bg-paper-2 p-1"
        >
          {SCENES.map((scene, idx) => {
            const isSelected = idx === mobileIndex;
            return (
              <button
                key={scene.number}
                ref={(el) => {
                  mobileTabRefs.current[idx] = el;
                }}
                id={`${tabsId}-tab-${scene.number}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => selectMobileScene(idx)}
                onKeyDown={(e) => handleMobileTabKeyDown(e, idx)}
                className={`ni-press relative flex min-h-[44px] flex-col items-center justify-center rounded-[13px] px-1 py-1.5 text-center transition-colors ${
                  isSelected
                    ? "bg-obsidian font-semibold text-white shadow-[var(--shadow-xs)]"
                    : "bg-transparent font-medium text-ink-2 hover:bg-white/70 hover:text-ink"
                }`}
              >
                <span
                  className={`font-mono text-[10px] leading-none tabular-nums ${
                    isSelected ? "text-white/75" : "text-muted"
                  }`}
                >
                  {scene.number}
                </span>
                <span className="mt-1 text-[11.5px] leading-none sm:text-[12.5px]">
                  {scene.shortLabel}
                </span>
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="mt-1 h-[2px] w-4 rounded-full bg-white/80"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Unified studio card (swipeable stage + concise caption + prev/next controls) */}
        <div
          role="tabpanel"
          aria-labelledby={`${tabsId}-tab-${activeMobileScene.number}`}
          className="overflow-hidden rounded-[22px] border border-rule bg-white shadow-[var(--shadow-card)]"
        >
          <div
            onTouchStart={(e) => {
              touchStartXRef.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              const startX = touchStartXRef.current;
              touchStartXRef.current = null;
              if (startX === null) return;
              const endX = e.changedTouches[0]?.clientX;
              if (typeof endX !== "number") return;
              const delta = endX - startX;
              if (Math.abs(delta) >= 44) {
                selectMobileScene(mobileIndex + (delta < 0 ? 1 : -1));
              }
            }}
            className="relative h-[256px] w-full overflow-hidden bg-gradient-to-br from-paper-2 via-[#f7f8fa] to-[#eef0f4] sm:h-[280px]"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={activeMobileScene.number}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="h-full w-full"
              >
                <ActiveMobileSceneComponent />
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="border-t border-rule bg-white px-4 py-4 sm:px-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="font-mono text-[11px] font-semibold text-muted tabular-nums">
                  {activeMobileScene.number} / 0{SCENES.length}
                </span>
                <h3 className="mt-0.5 text-[17px] font-bold tracking-[-0.02em] text-ink">
                  {activeMobileScene.title}
                </h3>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Previous chapter"
                  onClick={() => selectMobileScene(mobileIndex - 1)}
                  className="ni-press inline-flex h-9 w-9 items-center justify-center rounded-full border border-rule bg-paper text-ink hover:border-[#c4c7d0] hover:bg-white"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next chapter"
                  onClick={() => selectMobileScene(mobileIndex + 1)}
                  className="ni-press inline-flex h-9 w-9 items-center justify-center rounded-full border border-rule bg-paper text-ink hover:border-[#c4c7d0] hover:bg-white"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <p className="mt-1.5 text-[13.5px] leading-[1.58] text-ink-2 sm:text-[14px]">
              {activeMobileScene.body}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
