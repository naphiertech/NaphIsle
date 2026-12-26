"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AltArrowDownIcon as ChevronDown,
  AltArrowUpIcon as ChevronUp,
  ArrowUpIcon as ArrowUp,
  BatteryChargeMinimalisticIcon as BatteryCharge,
  CloudSunIcon as CloudSun,
  CodeSquareIcon as TerminalIcon,
  FolderWithFilesIcon as FolderIcon,
  MagnifierIcon as SearchIcon,
  MaximizeIcon as Maximize2,
  MinimizeIcon as Minimize2,
  MusicNote2Icon as MusicIcon,
  NotesIcon as NotesIcon,
  VolumeLoudIcon as Volume2,
  WiFiRouterMinimalisticIcon as WifiIcon,
} from "@solar-icons/react/bold-duotone";
import {
  ALL_WIDGET_IDS,
  MockIslandAdapter,
  WIDGET_META,
  type WidgetId,
} from "@bezell/island-core";
import { IslandShell, LIQUID_PILL_SPRING } from "@bezell/island-ui";
import { BrandMark, WindowsIcon } from "./BrandMark";

const FEATURED_WIDGETS: WidgetId[] = [
  "now-playing",
  "controls",
  "weather",
  "vitals",
];

const MORE_WIDGETS: WidgetId[] = ALL_WIDGET_IDS.filter(
  (id) => !FEATURED_WIDGETS.includes(id)
);

const MOBILE_WIDGET_ORDER: WidgetId[] = [...FEATURED_WIDGETS, ...MORE_WIDGETS];

const LIVE_HUD_SAMPLES = [
  {
    label: "Bluetooth",
    build: (timestamp: number) => ({
      kind: "bluetooth" as const,
      deviceName: "Sony WH-1000XM5",
      connected: true,
      batteryPercent: 88,
      timestamp,
    }),
  },
  {
    label: "Charging",
    build: (timestamp: number) => ({
      kind: "power" as const,
      percent: 84,
      charging: true,
      pluggedIn: true,
      lowBattery: false,
      label: "Charging",
      timestamp,
    }),
  },
  {
    label: "Caps Lock",
    build: (timestamp: number) => ({
      kind: "lock-key" as const,
      key: "caps" as const,
      enabled: true,
      timestamp,
    }),
  },
  {
    label: "Brightness",
    build: (timestamp: number) => ({
      kind: "brightness" as const,
      level: 78,
      timestamp,
    }),
  },
];

export function LaptopSimulator() {
  const adapter = useMemo(() => new MockIslandAdapter(), []);
  const [expanded, setExpanded] = useState(false);
  const [activeWidget, setActiveWidget] = useState<WidgetId>("clock");
  const [showAllWidgets, setShowAllWidgets] = useState(false);
  const [isPlayingDemo, setIsPlayingDemo] = useState(false);
  const [shape, setShape] = useState<"notch" | "floating">("notch");
  const [hudDemoIndex, setHudDemoIndex] = useState(0);
  const [isFullscreenOverlay, setIsFullscreenOverlay] = useState(false);
  const [taskbarTime, setTaskbarTime] = useState("10:42 AM");
  const [taskbarDate, setTaskbarDate] = useState("12/26/2026");
  const screenRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const syncClock = () => {
      const now = new Date();
      setTaskbarTime(
        now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
      );
      setTaskbarDate(
        now.toLocaleDateString([], {
          month: "numeric",
          day: "numeric",
          year: "numeric",
        }),
      );
    };
    syncClock();
    const id = window.setInterval(syncClock, 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const unsub = adapter.subscribe((evt) => {
      if (evt.type === "media") {
        setIsPlayingDemo(evt.payload.isPlaying);
      }
      if (evt.type === "settings") {
        setShape(evt.payload.shape);
      }
    });
    return () => {
      unsub();
      adapter.dispose();
    };
  }, [adapter]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreenOverlay(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isFullscreenOverlay) {
        setIsFullscreenOverlay(false);
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isFullscreenOverlay]);

  const handleSelectWidget = (widget: WidgetId) => {
    setActiveWidget(widget);
    setExpanded(true);
  };

  const handleSendNotification = () => {
    setExpanded(false);
    adapter.triggerTestNotification?.({
      appName: "Phone Link",
      appKey: "phone-link",
      title: "Jamie",
      body: "Running 5 min late, save me a seat",
    });
  };

  const handleTriggerLiveHud = () => {
    setExpanded(false);
    const sample = LIVE_HUD_SAMPLES[hudDemoIndex % LIVE_HUD_SAMPLES.length]!;
    setHudDemoIndex((prev) => prev + 1);
    adapter.triggerLiveHud?.(sample.build(Date.now()));
  };

  const handlePlayMusic = () => {
    if (isPlayingDemo) {
      adapter.mediaControl("pause");
    } else {
      adapter.mediaControl("play");
      setActiveWidget("now-playing");
      setExpanded(true);
    }
  };

  const handleToggleShape = () => {
    const next = shape === "notch" ? "floating" : "notch";
    adapter.updateSettings({ shape: next });
  };

  const handleReset = () => {
    adapter.resetDemo();
    setExpanded(false);
    setActiveWidget("clock");
    setShape("notch");
    setHudDemoIndex(0);
  };

  const enterTryOnScreen = async () => {
    setIsFullscreenOverlay(true);
    try {
      if (screenRef.current?.requestFullscreen) {
        await screenRef.current.requestFullscreen();
      }
    } catch {
      // Fallback fixed-viewport overlay remains active cleanly; Escape closes it
    }
  };

  const exitTryOnScreen = async () => {
    setIsFullscreenOverlay(false);
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    }
  };

  const nextHud = LIVE_HUD_SAMPLES[hudDemoIndex % LIVE_HUD_SAMPLES.length]!;
  const isDemoModified =
    expanded || isPlayingDemo || shape !== "notch" || hudDemoIndex > 0;

  return (
    <div className="mx-auto mt-7 grid max-w-[1160px] grid-cols-1 items-start gap-4 sm:mt-9 sm:gap-6 lg:mt-11 lg:grid-cols-[minmax(0,1fr)_248px] lg:items-center lg:gap-8">
      {/* Laptop Frame */}
      <div className="flex min-w-0 flex-col items-center">
        <div
          className={
            isFullscreenOverlay
              ? "fixed inset-0 z-50 flex flex-col bg-[#e9eaee]"
              : "w-full max-w-[880px]"
          }
          ref={screenRef}
        >
          <div
            className={
              isFullscreenOverlay
                ? "relative flex h-full w-full flex-col justify-between bg-[#e9eaee]"
                : "relative flex min-h-[244px] w-full flex-col justify-between overflow-hidden rounded-t-[16px] border-[7px] border-obsidian bg-[#e9eaee] shadow-[var(--shadow-elevated)] sm:aspect-[16/10] sm:min-h-0 sm:rounded-t-[20px] sm:border-[10px]"
            }
            onClick={(e) => {
              if (e.target === e.currentTarget && expanded) {
                setExpanded(false);
              }
            }}
          >
            {/* Top-edge Live Liquid Island (optically scaled on narrow phones when expanded so metrics never truncate or collide with the taskbar) */}
            <div
              className={`relative z-20 flex w-full justify-center ${
                shape === "floating" ? "pt-2.5 sm:pt-3" : "-mt-[1px] pt-0"
              }`}
            >
              <div
                className={`flex justify-center ${
                  expanded && !isFullscreenOverlay
                    ? "origin-top scale-[0.72] sm:scale-100"
                    : "origin-top scale-100"
                }`}
              >
                <IslandShell
                  adapter={adapter}
                  expanded={expanded}
                  onExpandedChange={setExpanded}
                  activeWidget={activeWidget}
                  onActiveWidgetChange={setActiveWidget}
                  enableDemoAudio
                />
              </div>
            </div>

            {/* Exit fullscreen button when in Try-on-screen mode */}
            {isFullscreenOverlay && (
              <button
                type="button"
                onClick={exitTryOnScreen}
                className="ni-press absolute top-4 right-5 z-30 inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-rule bg-white/94 px-3.5 py-1.5 text-[12.5px] font-medium text-ink shadow-[var(--shadow-xs)] backdrop-blur hover:bg-white"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                Exit preview
              </button>
            )}

            {/* Idle prompt overlay ("This is Bezell · click it") */}
            {!expanded && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={LIQUID_PILL_SPRING}
                className="pointer-events-none absolute top-[44px] left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-1.5 text-center sm:top-[58px] sm:gap-2.5"
              >
                <ArrowUp className="h-4 w-4 text-muted sm:h-5 sm:w-5" />
                <p className="whitespace-nowrap text-[12.5px] font-medium text-ink-2 sm:text-[13.5px]">
                  <span className="sm:hidden">This is Bezell · tap it</span>
                  <span className="hidden sm:inline">
                    This is Bezell · click it
                  </span>
                </p>
                {!isFullscreenOverlay && (
                  <button
                    type="button"
                    onClick={enterTryOnScreen}
                    className="ni-press pointer-events-auto inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-full border border-rule bg-white/95 px-3.5 py-1.5 text-[12px] font-medium text-ink shadow-[var(--shadow-xs)] transition-colors hover:border-[#c4c7d0] hover:bg-white sm:text-[12.5px]"
                  >
                    <span>Try it on your screen</span>
                    <Maximize2 className="h-3 w-3 text-muted" />
                  </button>
                )}
              </motion.div>
            )}

            {/* Simulated Windows 11 Taskbar — tactile Mica-light dock with interactive pinned apps & system tray */}
            <div className="relative z-10 flex h-9 w-full shrink-0 items-center justify-between border-t border-black/[0.08] bg-[#f6f7f9]/92 px-2.5 backdrop-blur-md sm:h-11 sm:px-3">
              {/* Left: Weather widget pill */}
              <button
                type="button"
                onClick={() => handleSelectWidget("weather")}
                title="Open Weather widget"
                className="hidden h-8 items-center gap-2 rounded-lg px-2 text-left transition-colors hover:bg-black/[0.05] sm:flex"
              >
                <CloudSun className="h-4 w-4 text-ink" />
                <div className="flex flex-col leading-none">
                  <span className="text-[11px] font-semibold text-ink tabular-nums">
                    17°C
                  </span>
                  <span className="mt-0.5 text-[9.5px] text-muted">
                    Partly cloudy
                  </span>
                </div>
              </button>

              {/* Center: Windows 11 Start, Search pill, and interactive pinned apps */}
              <div className="mx-auto flex items-center gap-1 sm:mx-0">
                <button
                  type="button"
                  onClick={() => setExpanded((prev) => !prev)}
                  title="Toggle Bezell"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-ink transition-colors hover:bg-black/[0.06] active:scale-[0.95]"
                >
                  <WindowsIcon className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectWidget("clipboard")}
                  title="Open Clipboard & Quick Search"
                  className="hidden h-7 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white/85 px-2.5 text-[11px] text-muted shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-black/[0.14] hover:text-ink md:flex"
                >
                  <SearchIcon className="h-3 w-3 text-ink-2" />
                  <span>Search</span>
                </button>

                <span
                  aria-hidden="true"
                  className="mx-0.5 hidden h-4 w-px bg-black/[0.08] sm:block"
                />

                {[
                  {
                    id: "files" as WidgetId,
                    label: "Files Shelf",
                    Icon: FolderIcon,
                    running: true,
                    accent: false,
                  },
                  {
                    id: "now-playing" as WidgetId,
                    label: "Now Playing",
                    Icon: MusicIcon,
                    running: true,
                    accent: isPlayingDemo,
                  },
                  {
                    id: "coding-agents" as WidgetId,
                    label: "Coding Agents",
                    Icon: TerminalIcon,
                    running: true,
                    accent: false,
                  },
                  {
                    id: "notes" as WidgetId,
                    label: "Notes",
                    Icon: NotesIcon,
                    running: false,
                    accent: false,
                  },
                ].map(({ id, label, Icon, running, accent }) => {
                  const isActive = expanded && activeWidget === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleSelectWidget(id)}
                      title={`Open ${label} in Bezell`}
                      className={`group relative flex h-8 w-8 items-center justify-center rounded-lg transition-all active:scale-[0.94] ${
                        isActive
                          ? "bg-black/[0.08] text-ink shadow-[inset_0_0_0_1px_rgba(0,0,0,0.06)]"
                          : "text-ink-2 hover:bg-black/[0.05] hover:text-ink"
                      }`}
                    >
                      <Icon className="h-[16px] w-[16px] transition-transform group-hover:-translate-y-[0.5px]" />
                      {(running || isActive) && (
                        <span
                          aria-hidden="true"
                          className={`absolute bottom-[2px] h-[2.5px] rounded-full transition-all ${
                            isActive
                              ? "w-3.5 bg-obsidian"
                              : accent
                                ? "w-2 bg-[#16a34a]"
                                : "w-1.5 bg-black/30"
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Right: System tray (Bezell icon, quick-settings pill, stacked time & date) */}
              <div className="flex items-center gap-1 text-ink-2">
                <button
                  type="button"
                  onClick={() => setExpanded((prev) => !prev)}
                  title="Bezell tray icon"
                  className="hidden h-7 items-center gap-1 rounded-md px-1.5 transition-colors hover:bg-black/[0.05] sm:flex"
                >
                  <ChevronUp className="h-3 w-3 text-muted" />
                  <BrandMark size={15} />
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectWidget("volume-mixer")}
                  title="Open Volume Mixer & Quick Controls"
                  className="flex h-7 items-center gap-1.5 rounded-md px-1.5 text-ink transition-colors hover:bg-black/[0.05]"
                >
                  <WifiIcon className="h-3.5 w-3.5" />
                  <Volume2 className="h-3.5 w-3.5" />
                  <BatteryCharge className="hidden h-3.5 w-3.5 sm:block" />
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectWidget("clock")}
                  title="Open Clock widget"
                  className="hidden h-8 flex-col items-end justify-center rounded-md px-1.5 text-right leading-none transition-colors hover:bg-black/[0.05] sm:flex"
                >
                  <span className="text-[10.5px] font-medium text-ink tabular-nums">
                    {taskbarTime}
                  </span>
                  <span className="mt-0.5 text-[9.5px] text-muted tabular-nums">
                    {taskbarDate}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Laptop metallic base */}
          {!isFullscreenOverlay && (
            <div className="relative mx-auto h-3.5 w-full rounded-b-[14px] border border-[#d6d8de] bg-gradient-to-b from-[#edeef1] to-[#dcdee4] shadow-[var(--shadow-xs)] sm:w-[106%] sm:-translate-x-[3%]">
              <div className="mx-auto h-1.5 w-24 rounded-b-md bg-[#c9ccd4]" />
            </div>
          )}
        </div>
      </div>

      {/* Mobile / Tablet (<1024px): Compact 2-row control dock (horizontal widget strip + 1-row quick actions) */}
      <div className="flex w-full min-w-0 flex-col gap-2.5 text-left lg:hidden">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[11px] font-semibold tracking-wide text-muted uppercase">
            Try {ALL_WIDGET_IDS.length} Widgets
          </span>
          {isDemoModified ? (
            <button
              type="button"
              onClick={handleReset}
              className="text-[12px] font-medium text-ink underline decoration-black/25 underline-offset-4"
            >
              Reset demo
            </button>
          ) : (
            <span className="text-[11.5px] text-muted">Swipe →</span>
          )}
        </div>

        {/* Single-row horizontal scrollable widget chips */}
        <div
          role="group"
          aria-label="Choose a widget to preview"
          className="ni-hscroll-strip ni-hscroll-fade -mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5"
        >
          {MOBILE_WIDGET_ORDER.map((wid) => {
            const active = expanded && activeWidget === wid;
            const meta = WIDGET_META[wid];
            return (
              <button
                key={wid}
                type="button"
                aria-pressed={active}
                onClick={(e) => {
                  handleSelectWidget(wid);
                  e.currentTarget.scrollIntoView({
                    block: "nearest",
                    inline: "nearest",
                  });
                }}
                className={`ni-press inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] whitespace-nowrap transition-colors ${
                  active
                    ? "border-obsidian bg-obsidian font-semibold text-white"
                    : "border-rule bg-white text-ink-2 hover:border-[#c4c7d0] hover:text-ink"
                }`}
              >
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>

        {/* Single-row quick live-event actions */}
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={handleTriggerLiveHud}
            title={`Trigger Live HUD: ${nextHud.label}`}
            className="ni-press flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-rule bg-white px-2 text-[12px] font-medium text-ink transition-colors hover:border-[#c4c7d0]"
          >
            <span className="truncate">HUD</span>
            <span className="font-mono text-[10.5px] text-muted tabular-nums">
              {(hudDemoIndex % LIVE_HUD_SAMPLES.length) + 1}/
              {LIVE_HUD_SAMPLES.length}
            </span>
          </button>
          <button
            type="button"
            onClick={handleSendNotification}
            className="ni-press flex min-h-[36px] items-center justify-center rounded-xl border border-rule bg-white px-2 text-[12px] font-medium text-ink-2 transition-colors hover:border-[#c4c7d0] hover:text-ink"
          >
            Notify
          </button>
          <button
            type="button"
            onClick={handlePlayMusic}
            aria-pressed={isPlayingDemo}
            className={`ni-press flex min-h-[36px] items-center justify-center rounded-xl border px-2 text-[12px] font-medium transition-colors ${
              isPlayingDemo
                ? "border-obsidian bg-obsidian text-white"
                : "border-rule bg-white text-ink-2 hover:border-[#c4c7d0] hover:text-ink"
            }`}
          >
            {isPlayingDemo ? "Pause" : "Music"}
          </button>
          <button
            type="button"
            onClick={handleToggleShape}
            className="ni-press flex min-h-[36px] items-center justify-center rounded-xl border border-rule bg-white px-2 text-[12px] font-medium text-ink-2 transition-colors hover:border-[#c4c7d0] hover:text-ink"
          >
            {shape === "notch" ? "Notch" : "Floating"}
          </button>
        </div>
      </div>

      {/* Desktop (>=1024px): Unchanged Curated Simulator Controls */}
      <aside className="hidden w-full min-w-0 flex-col items-center gap-5 px-1 text-left lg:flex lg:w-auto lg:items-start lg:px-0">
        <div className="w-full">
          <div className="mb-2.5 text-center text-[12px] font-semibold tracking-wide text-muted uppercase lg:text-left">
            Featured Widgets
          </div>
          <div className="flex flex-wrap justify-center gap-1.5 lg:flex-col lg:items-stretch">
            {FEATURED_WIDGETS.map((wid) => {
              const active = expanded && activeWidget === wid;
              const meta = WIDGET_META[wid];
              return (
                <button
                  key={wid}
                  type="button"
                  onClick={() => handleSelectWidget(wid)}
                  className={`ni-press flex min-h-[34px] items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-[13px] transition-colors ${
                    active
                      ? "border-obsidian bg-obsidian font-semibold text-white"
                      : "border-rule bg-white text-ink-2 hover:border-[#c4c7d0] hover:text-ink"
                  }`}
                >
                  <span>{meta.label}</span>
                  {active && (
                    <span className="h-1.5 w-1.5 rounded-full bg-white" />
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            aria-expanded={showAllWidgets}
            onClick={() => setShowAllWidgets((v) => !v)}
            className="mt-2.5 inline-flex min-h-[32px] w-full items-center justify-center gap-1.5 rounded-xl px-2.5 text-[12.5px] font-medium text-muted transition-colors hover:bg-paper-2 hover:text-ink lg:justify-between"
          >
            <span>
              {showAllWidgets ? "Hide extra widgets" : `All ${ALL_WIDGET_IDS.length} widgets`}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                showAllWidgets ? "rotate-180" : ""
              }`}
            />
          </button>

          {showAllWidgets && (
            <div className="mt-1.5 flex flex-wrap justify-center gap-1.5 lg:grid lg:grid-cols-2">
              {MORE_WIDGETS.map((wid) => {
                const active = expanded && activeWidget === wid;
                const meta = WIDGET_META[wid];
                return (
                  <button
                    key={wid}
                    type="button"
                    onClick={() => handleSelectWidget(wid)}
                    className={`ni-press min-h-[32px] rounded-lg border px-2.5 py-1 text-[12px] transition-colors ${
                      active
                        ? "border-obsidian bg-obsidian font-semibold text-white"
                        : "border-rule bg-white text-ink-2 hover:border-[#c4c7d0] hover:text-ink"
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="w-full border-t border-rule pt-4">
          <div className="mb-2.5 text-center text-[12px] font-semibold tracking-wide text-muted uppercase lg:text-left">
            Try Live Events
          </div>
          <div className="flex flex-wrap justify-center gap-1.5 lg:flex-col lg:items-stretch">
            <button
              type="button"
              onClick={handleTriggerLiveHud}
              className="ni-press flex min-h-[34px] items-center justify-between gap-2 rounded-xl border border-rule bg-white px-3 py-1.5 text-[12.5px] font-medium text-ink transition-colors hover:border-[#c4c7d0]"
            >
              <span>Live HUD: {nextHud.label}</span>
              <span className="font-mono text-[11px] text-muted">
                {(hudDemoIndex % LIVE_HUD_SAMPLES.length) + 1}/{LIVE_HUD_SAMPLES.length}
              </span>
            </button>
            <button
              type="button"
              onClick={handleSendNotification}
              className="ni-press flex min-h-[34px] items-center justify-between rounded-xl border border-rule bg-white px-3 py-1.5 text-[12.5px] font-medium text-ink-2 transition-colors hover:border-[#c4c7d0] hover:text-ink"
            >
              <span>Send notification</span>
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePlayMusic}
                className={`ni-press flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                  isPlayingDemo
                    ? "border-obsidian bg-obsidian text-white"
                    : "border-rule bg-white text-ink-2 hover:border-[#c4c7d0] hover:text-ink"
                }`}
              >
                <span>{isPlayingDemo ? "Pause" : "Music"}</span>
              </button>
              <button
                type="button"
                onClick={handleToggleShape}
                className="ni-press flex min-h-[34px] flex-1 items-center justify-center rounded-xl border border-rule bg-white px-3 py-1.5 text-[12.5px] font-medium text-ink-2 transition-colors hover:border-[#c4c7d0] hover:text-ink"
              >
                {shape === "notch" ? "Notch" : "Floating"}
              </button>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="mt-1 inline-flex min-h-[30px] items-center justify-center text-[12.5px] font-medium text-muted underline decoration-rule underline-offset-4 transition-colors hover:text-ink lg:justify-start lg:px-1"
            >
              Reset demo
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
