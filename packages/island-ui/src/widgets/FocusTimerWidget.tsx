"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  AltArrowDownIcon as ChevronDown,
  FlagIcon as Flag,
  MinusIcon as Minus,
  PauseIcon as Pause,
  PlayIcon as Play,
  AddIcon as Plus,
  RestartIcon as RotateCcw,
  SettingsIcon as Settings,
} from "@solar-icons/react/bold-duotone";
import type { FocusSettings, FocusTimerState } from "@naphisle/island-core";
import { formatDuration, formatStopwatch } from "../time";
import { islandAudio } from "../sound";
import { LIQUID_PILL_SPRING } from "../motion";
import { Tooltip } from "../Tooltip";

export interface FocusTimerWidgetProps {
  settings: FocusSettings;
  state: FocusTimerState;
  onUpdateFocusSettings: (patch: Partial<FocusSettings>) => void;
  onStateChange: React.Dispatch<React.SetStateAction<FocusTimerState>>;
  onZenOverlayChange: (active: boolean) => void;
  onOpenSettings: () => void;
}

const MODES: { id: FocusTimerState["mode"]; label: string }[] = [
  { id: "pomodoro", label: "Pomodoro" },
  { id: "zen", label: "Zen" },
  { id: "timer", label: "Timer" },
  { id: "stopwatch", label: "Stopwatch" },
];

const POMODORO_SUBTABS = [
  { id: "work", label: "Work" },
  { id: "short-break", label: "Short break" },
  { id: "long-break", label: "Long break" },
  { id: "sessions", label: "Sessions" },
] as const;

type PomoSubTab = (typeof POMODORO_SUBTABS)[number]["id"];

const NOISE_OPTIONS: { id: FocusSettings["zenNoise"]; label: string }[] = [
  { id: "off", label: "Off" },
  { id: "white", label: "White" },
  { id: "pink", label: "Pink" },
  { id: "brown", label: "Brown" },
];

export function FocusTimerWidget({
  settings,
  state,
  onUpdateFocusSettings,
  onStateChange,
  onZenOverlayChange,
  onOpenSettings,
}: FocusTimerWidgetProps) {
  const [pomoTab, setPomoTab] = useState<PomoSubTab>("work");
  const [noiseMenuOpen, setNoiseMenuOpen] = useState(false);

  const selectMode = (mode: FocusTimerState["mode"]) => {
    islandAudio.stopZenNoise();
    onZenOverlayChange(false);
    const defaultMin =
      mode === "pomodoro"
        ? settings.workMinutes
        : mode === "zen"
          ? settings.zenMinutes
          : settings.timerMinutes;
    onStateChange({
      mode,
      phase: "work",
      running: false,
      remainingMs: defaultMin * 60_000,
      elapsedMs: 0,
      completedSessions: state.completedSessions,
      laps: [],
    });
  };

  const applyPresetMinutes = (mins: number) => {
    if (state.mode === "pomodoro" && pomoTab === "work") {
      onUpdateFocusSettings({ workMinutes: mins });
      onStateChange((prev) => ({ ...prev, remainingMs: mins * 60_000 }));
    } else if (state.mode === "zen") {
      onUpdateFocusSettings({ zenMinutes: mins });
      onStateChange((prev) => ({ ...prev, remainingMs: mins * 60_000 }));
    } else if (state.mode === "timer") {
      onUpdateFocusSettings({ timerMinutes: mins });
      onStateChange((prev) => ({ ...prev, remainingMs: mins * 60_000 }));
    }
  };

  const adjustValue = (delta: number) => {
    if (state.mode === "pomodoro") {
      if (pomoTab === "work") {
        const next = Math.max(5, Math.min(90, settings.workMinutes + delta * 5));
        onUpdateFocusSettings({ workMinutes: next });
        onStateChange((prev) => ({ ...prev, remainingMs: next * 60_000 }));
      } else if (pomoTab === "short-break") {
        const next = Math.max(1, Math.min(30, settings.shortBreakMinutes + delta));
        onUpdateFocusSettings({ shortBreakMinutes: next });
      } else if (pomoTab === "long-break") {
        const next = Math.max(5, Math.min(60, settings.longBreakMinutes + delta * 5));
        onUpdateFocusSettings({ longBreakMinutes: next });
      } else {
        const next = Math.max(1, Math.min(12, settings.workSessions + delta));
        onUpdateFocusSettings({ workSessions: next });
      }
    } else if (state.mode === "zen") {
      const next = Math.max(5, Math.min(120, settings.zenMinutes + delta * 5));
      onUpdateFocusSettings({ zenMinutes: next });
      onStateChange((prev) => ({ ...prev, remainingMs: next * 60_000 }));
    } else if (state.mode === "timer") {
      const next = Math.max(1, Math.min(1440, settings.timerMinutes + delta));
      onUpdateFocusSettings({ timerMinutes: next });
      onStateChange((prev) => ({ ...prev, remainingMs: next * 60_000 }));
    }
  };

  const toggleRun = () => {
    const willRun = !state.running;
    if (state.mode === "zen") {
      if (willRun) {
        islandAudio.setZenNoise(settings.zenNoise);
        onZenOverlayChange(true);
      } else {
        islandAudio.stopZenNoise();
        onZenOverlayChange(false);
      }
    }
    onStateChange((prev) => ({
      ...prev,
      running: willRun,
      remainingMs:
        prev.remainingMs <= 0 && prev.mode !== "stopwatch"
          ? (prev.mode === "pomodoro"
              ? settings.workMinutes
              : prev.mode === "zen"
                ? settings.zenMinutes
                : settings.timerMinutes) * 60_000
          : prev.remainingMs,
    }));
  };

  const resetTimer = () => {
    islandAudio.stopZenNoise();
    onZenOverlayChange(false);
    const mins =
      state.mode === "pomodoro"
        ? settings.workMinutes
        : state.mode === "zen"
          ? settings.zenMinutes
          : settings.timerMinutes;
    onStateChange((prev) => ({
      ...prev,
      running: false,
      remainingMs: mins * 60_000,
      elapsedMs: 0,
      laps: [],
    }));
  };

  const recordLap = () => {
    onStateChange((prev) => ({
      ...prev,
      laps: [prev.elapsedMs, ...prev.laps].slice(0, 6),
    }));
  };

  const configuredMs =
    state.mode === "pomodoro"
      ? (state.phase === "short-break"
          ? settings.shortBreakMinutes
          : state.phase === "long-break"
            ? settings.longBreakMinutes
            : settings.workMinutes) * 60_000
      : state.mode === "zen"
        ? settings.zenMinutes * 60_000
        : settings.timerMinutes * 60_000;

  const isPausedMidCountdown =
    !state.running &&
    state.mode !== "stopwatch" &&
    state.remainingMs > 0 &&
    state.remainingMs < configuredMs;

  const isCountdownActive =
    state.mode !== "stopwatch" && (state.running || isPausedMidCountdown);

  const progressRatio =
    isCountdownActive && configuredMs > 0
      ? Math.max(0, Math.min(1, 1 - state.remainingMs / configuredMs))
      : 0;

  const presets =
    state.mode === "timer"
      ? [5, 10, 15, 30]
      : state.mode === "zen" || (state.mode === "pomodoro" && pomoTab === "work")
        ? [15, 25, 45, 60]
        : null;

  const currentPresetValue =
    state.mode === "timer"
      ? settings.timerMinutes
      : state.mode === "zen"
        ? settings.zenMinutes
        : settings.workMinutes;

  const displayCenterValue = () => {
    if (state.mode === "stopwatch") {
      return { main: formatStopwatch(state.elapsedMs), unit: "" };
    }
    if (isCountdownActive) {
      return { main: formatDuration(Math.ceil(state.remainingMs / 1000)), unit: "" };
    }
    if (state.mode === "pomodoro") {
      if (pomoTab === "work") return { main: String(settings.workMinutes), unit: "min" };
      if (pomoTab === "short-break")
        return { main: String(settings.shortBreakMinutes), unit: "min" };
      if (pomoTab === "long-break")
        return { main: String(settings.longBreakMinutes), unit: "min" };
      return { main: String(settings.workSessions), unit: "sessions" };
    }
    if (state.mode === "zen") return { main: String(settings.zenMinutes), unit: "min" };
    return { main: String(settings.timerMinutes), unit: "min" };
  };

  const center = displayCenterValue();

  return (
    <div className="flex h-full w-full flex-col justify-between px-1 py-0.5">
      {/* Top context bar */}
      <div className="flex min-h-[24px] items-center justify-center gap-3">
        {state.mode === "pomodoro" && !isCountdownActive && (
          <div className="flex items-center gap-2.5 text-[11px]">
            {POMODORO_SUBTABS.map((tab) => {
              const active = tab.id === pomoTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPomoTab(tab.id)}
                  className={`ni-press transition-colors ${
                    active
                      ? "font-semibold text-white"
                      : "text-white/42 hover:text-white/75"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}

        {isCountdownActive && state.mode === "pomodoro" && (
          <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[10.5px] font-medium text-white/75">
            {state.phase === "work"
              ? `Focus · Session ${state.completedSessions + 1}/${settings.workSessions}`
              : state.phase === "short-break"
                ? "Short Break"
                : "Long Break"}
          </span>
        )}

        {state.mode === "zen" && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setNoiseMenuOpen((v) => !v)}
              className="ni-press flex items-center gap-1 rounded-full bg-white/8 px-2.5 py-0.5 text-[11px] text-white/80 hover:bg-white/14"
            >
              <span>
                Noise:{" "}
                <strong className="font-medium capitalize text-white">
                  {settings.zenNoise}
                </strong>
              </span>
              <ChevronDown className="h-3 w-3 opacity-70" />
            </button>
            {noiseMenuOpen && (
              <div className="absolute top-full left-1/2 z-30 mt-1 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/12 bg-[#161618] p-1 shadow-xl">
                {NOISE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onUpdateFocusSettings({ zenNoise: opt.id });
                      if (state.running) {
                        islandAudio.setZenNoise(opt.id);
                      }
                      setNoiseMenuOpen(false);
                    }}
                    className={`ni-press rounded-full px-2 py-0.5 text-[10.5px] ${
                      settings.zenNoise === opt.id
                        ? "bg-white font-medium text-[#0a0a0a]"
                        : "text-white/65 hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {state.mode === "timer" && !isCountdownActive && presets && (
          <div className="flex items-center gap-1">
            {presets.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => applyPresetMinutes(m)}
                className={`ni-press rounded-full px-2 py-0.5 text-[10px] font-medium tabular-nums ${
                  currentPresetValue === m
                    ? "bg-white/16 text-white"
                    : "bg-white/[0.05] text-white/48 hover:bg-white/10 hover:text-white/85"
                }`}
              >
                {m}m
              </button>
            ))}
          </div>
        )}

        {state.mode === "stopwatch" && state.laps.length > 0 && (
          <div className="flex items-center gap-2 text-[10.5px] text-white/55 tabular-nums">
            <span>
              Lap {state.laps.length}: {formatStopwatch(state.laps[0]!)}
            </span>
          </div>
        )}
      </div>

      {/* Center Display + Steppers + Progress Track / Quick Presets */}
      <div className="flex flex-col items-center gap-1.5">
        <div className="flex items-center justify-center gap-7">
          {state.mode !== "stopwatch" && !isCountdownActive ? (
            <button
              type="button"
              aria-label="Decrease"
              onClick={() => adjustValue(-1)}
              className="ni-press flex h-8 w-8 items-center justify-center rounded-full text-white/55 hover:bg-white/10 hover:text-white"
            >
              <Minus className="h-4 w-4" />
            </button>
          ) : state.running || state.elapsedMs > 0 || isPausedMidCountdown ? (
            <button
              type="button"
              aria-label="Reset timer"
              onClick={resetTimer}
              className="ni-press flex h-8 w-8 items-center justify-center rounded-full text-white/50 hover:bg-white/10 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          ) : (
            <div className="w-8" />
          )}

          <div className="flex items-baseline gap-1.5">
            <span className="text-[44px] leading-none font-light tracking-[-0.04em] text-white tabular-nums">
              {center.main}
            </span>
            {center.unit && (
              <span className="text-[12px] text-white/45">{center.unit}</span>
            )}
          </div>

          {state.mode !== "stopwatch" && !isCountdownActive ? (
            <button
              type="button"
              aria-label="Increase"
              onClick={() => adjustValue(1)}
              className="ni-press flex h-8 w-8 items-center justify-center rounded-full text-white/55 hover:bg-white/10 hover:text-white"
            >
              <Plus className="h-4 w-4" />
            </button>
          ) : state.mode === "stopwatch" && state.running ? (
            <button
              type="button"
              aria-label="Record lap"
              onClick={recordLap}
              className="ni-press flex h-8 w-8 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
            >
              <Flag className="h-3.5 w-3.5" />
            </button>
          ) : (
            <div className="w-8" />
          )}
        </div>

        {/* Hairline live progress bar when running/paused, OR 1-click presets when idle */}
        {isCountdownActive ? (
          <div className="h-[3px] w-44 overflow-hidden rounded-full bg-white/12">
            <div
              className="h-full rounded-full bg-[#ffb340] transition-[width] duration-200 ease-linear"
              style={{ width: `${Math.round(progressRatio * 100)}%` }}
            />
          </div>
        ) : presets && state.mode !== "timer" ? (
          <div className="flex items-center gap-1">
            {presets.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => applyPresetMinutes(m)}
                className={`ni-press rounded-full px-2 py-0.5 text-[9.5px] font-medium tabular-nums ${
                  currentPresetValue === m
                    ? "bg-white/16 text-white"
                    : "text-white/40 hover:bg-white/[0.08] hover:text-white/80"
                }`}
              >
                {m}m
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Bottom bar: Settings gear + 4 mode tabs + Play/Pause */}
      <div className="flex items-center justify-between gap-2">
        <Tooltip label="Focus settings" side="top">
          <button
            type="button"
            aria-label="Focus settings"
            onClick={onOpenSettings}
            className="ni-press flex h-7 w-7 items-center justify-center rounded-full text-white/45 hover:bg-white/10 hover:text-white/85"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
        </Tooltip>

        <div className="flex items-center gap-1 rounded-full bg-white/[0.04] p-0.5">
          {MODES.map((m) => {
            const active = m.id === state.mode;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => selectMode(m.id)}
                className={`relative rounded-full px-2.5 py-1 text-[11px] transition-colors ${
                  active ? "font-semibold text-white" : "text-white/45 hover:text-white/75"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="focus-mode-pill"
                    transition={LIQUID_PILL_SPRING}
                    className="absolute inset-0 rounded-full bg-white/12"
                  />
                )}
                <span className="relative z-10">{m.label}</span>
              </button>
            );
          })}
        </div>

        <Tooltip label={state.running ? "Pause" : `Start ${state.mode}`} side="top">
          <button
            type="button"
            aria-label={state.running ? "Pause focus timer" : `Start ${state.mode}`}
            onClick={toggleRun}
            className="ni-press flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#0a0a0a] shadow hover:bg-white/90"
          >
            {state.running ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="ml-0.5 h-3.5 w-3.5" />
            )}
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
