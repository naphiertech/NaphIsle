"use client";

import React, { useEffect, useState } from "react";
import {
  BluetoothIcon as Bluetooth,
  CupHotIcon as Coffee,
  LockKeyholeIcon as Lock,
  MicrophoneIcon as Mic,
  MicrophoneOffIcon as MicOff,
  MoonIcon as Moon,
  PipetteIcon as Pipette,
  ScissorsIcon as Scissors,
  SunIcon as Sun,
  WiFiIcon as Wifi,
} from "@solar-icons/react/bold-duotone";
import type { QuickControlsState } from "@naphisle/island-core";
import { Tooltip } from "../Tooltip";

export interface QuickControlsWidgetProps {
  state: QuickControlsState;
  onSetKeepAwake: (active: boolean, durationMinutes?: number | null) => void;
  onSetBrightness: (level: number) => void;
  onSetRadio: (kind: "wifi" | "bluetooth", enabled: boolean) => void;
  onToggleMicMute: () => void;
  onSystemAction: (action: "lock" | "sleep" | "snip") => void;
  onStartEyedropper: () => void;
}

const AWAKE_PRESETS: { label: string; minutes: number | null }[] = [
  { label: "∞", minutes: null },
  { label: "30m", minutes: 30 },
  { label: "1h", minutes: 60 },
  { label: "2h", minutes: 120 },
];

function formatRemainingAwake(untilMs: number | null, nowMs: number): string {
  if (!untilMs) return "∞";
  const remMin = Math.max(1, Math.ceil((untilMs - nowMs) / 60_000));
  if (remMin >= 60) {
    const h = Math.floor(remMin / 60);
    const m = remMin % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  return `${remMin}m`;
}

export const QuickControlsWidget = React.memo(function QuickControlsWidget({
  state,
  onSetKeepAwake,
  onSetBrightness,
  onSetRadio,
  onToggleMicMute,
  onSystemAction,
  onStartEyedropper,
}: QuickControlsWidgetProps) {
  const [confirmSleep, setConfirmSleep] = useState(false);
  const [localBrightness, setLocalBrightness] = useState(state.brightness);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setLocalBrightness(state.brightness);
  }, [state.brightness]);

  useEffect(() => {
    if (!confirmSleep) return;
    const t = setTimeout(() => setConfirmSleep(false), 3500);
    return () => clearTimeout(t);
  }, [confirmSleep]);

  useEffect(() => {
    if (!state.keepAwakeActive || !state.keepAwakeUntilMs) return;
    const id = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(id);
  }, [state.keepAwakeActive, state.keepAwakeUntilMs]);

  return (
    <div className="flex h-full w-full flex-col justify-between gap-2 select-none">
      {/* Row 1: Keep-Awake (Caffeine) Strip */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-1.5">
        <button
          type="button"
          onClick={() => onSetKeepAwake(!state.keepAwakeActive, state.keepAwakeDurationMin)}
          className="ni-press flex items-center gap-2 text-left focus:outline-none"
        >
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-lg transition-colors ${
              state.keepAwakeActive
                ? "bg-[#ffb340]/20 text-[#ffb340]"
                : "bg-white/[0.07] text-white/60"
            }`}
          >
            <Coffee className="h-3.5 w-3.5" />
          </span>
          <div className="leading-tight">
            <div className="text-[11.5px] font-semibold text-white">
              Keep Awake
            </div>
            <div className="text-[10px] text-white/45 tabular-nums">
              {state.keepAwakeActive
                ? `Active · ${formatRemainingAwake(state.keepAwakeUntilMs, nowMs)}`
                : "Prevent sleep & dim"}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1">
          {AWAKE_PRESETS.map((preset) => {
            const activePreset =
              state.keepAwakeActive && state.keepAwakeDurationMin === preset.minutes;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  if (activePreset) {
                    onSetKeepAwake(false);
                  } else {
                    onSetKeepAwake(true, preset.minutes);
                  }
                }}
                className={`ni-press rounded-md px-1.5 py-0.5 text-[10.5px] font-medium transition-colors tabular-nums ${
                  activePreset
                    ? "bg-[#ffb340] text-[#0a0a0a]"
                    : "bg-white/[0.07] text-white/65 hover:bg-white/[0.14] hover:text-white"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Row 2: Display Brightness Slider */}
      <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-1.5">
        <Sun
          className={`h-3.5 w-3.5 shrink-0 ${
            state.brightnessSupported ? "text-white/80" : "text-white/30"
          }`}
        />
        {state.brightnessSupported ? (
          <>
            <input
              type="range"
              aria-label="Display brightness"
              min={5}
              max={100}
              value={localBrightness}
              onChange={(e) => {
                const next = Number(e.target.value);
                setLocalBrightness(next);
                onSetBrightness(next);
              }}
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-white"
            />
            <span className="w-8 text-right text-[11px] font-medium text-white/75 tabular-nums">
              {localBrightness}%
            </span>
          </>
        ) : (
          <span className="text-[11px] text-white/40">
            Brightness not supported on this display
          </span>
        )}
      </div>

      {/* Row 3: Hardware Radios + Utility & Power Actions */}
      <div className="grid grid-cols-7 gap-1.5">
        <Tooltip
          label={
            state.wifiSupported
              ? state.wifiEnabled
                ? "Wi-Fi On"
                : "Wi-Fi Off"
              : "Wi-Fi unavailable"
          }
          side="top"
        >
          <button
            type="button"
            disabled={!state.wifiSupported}
            onClick={() => onSetRadio("wifi", !state.wifiEnabled)}
            className={`ni-press flex flex-col items-center justify-center gap-1 rounded-xl border py-2 text-[10px] font-medium transition-colors ${
              !state.wifiSupported
                ? "cursor-not-allowed border-white/[0.05] bg-white/[0.02] text-white/25"
                : state.wifiEnabled
                  ? "border-[#6ea8fe]/35 bg-[#6ea8fe]/15 text-[#9bc4ff]"
                  : "border-white/[0.08] bg-white/[0.04] text-white/60 hover:bg-white/[0.09] hover:text-white"
            }`}
          >
            <Wifi className="h-3.5 w-3.5" />
            <span>Wi-Fi</span>
          </button>
        </Tooltip>

        <Tooltip
          label={
            state.bluetoothSupported
              ? state.bluetoothEnabled
                ? "Bluetooth On"
                : "Bluetooth Off"
              : "Bluetooth unavailable"
          }
          side="top"
        >
          <button
            type="button"
            disabled={!state.bluetoothSupported}
            onClick={() => onSetRadio("bluetooth", !state.bluetoothEnabled)}
            className={`ni-press flex flex-col items-center justify-center gap-1 rounded-xl border py-2 text-[10px] font-medium transition-colors ${
              !state.bluetoothSupported
                ? "cursor-not-allowed border-white/[0.05] bg-white/[0.02] text-white/25"
                : state.bluetoothEnabled
                  ? "border-[#6ea8fe]/35 bg-[#6ea8fe]/15 text-[#9bc4ff]"
                  : "border-white/[0.08] bg-white/[0.04] text-white/60 hover:bg-white/[0.09] hover:text-white"
            }`}
          >
            <Bluetooth className="h-3.5 w-3.5" />
            <span>BT</span>
          </button>
        </Tooltip>

        <Tooltip label={state.micMuted ? "Unmute microphone" : "Mute microphone"} side="top">
          <button
            type="button"
            onClick={onToggleMicMute}
            className={`ni-press flex flex-col items-center justify-center gap-1 rounded-xl border py-2 text-[10px] font-medium transition-colors ${
              state.micMuted
                ? "border-[#ff6b6b]/40 bg-[#ff6b6b]/15 text-[#ff8a8a]"
                : "border-white/[0.08] bg-white/[0.04] text-white/75 hover:bg-white/[0.09] hover:text-white"
            }`}
          >
            {state.micMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            <span>{state.micMuted ? "Muted" : "Mic"}</span>
          </button>
        </Tooltip>

        <Tooltip
          label={
            state.lastPickedHex
              ? `Pick color (last: ${state.lastPickedHex})`
              : "Pick color from screen"
          }
          side="top"
        >
          <button
            type="button"
            onClick={onStartEyedropper}
            className="ni-press relative flex flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-white/[0.04] py-2 text-[10px] font-medium text-white/75 transition-colors hover:bg-white/[0.1] hover:text-white"
          >
            {state.lastPickedHex && (
              <span
                className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-1 ring-white/40"
                style={{ backgroundColor: state.lastPickedHex }}
              />
            )}
            <Pipette className="h-3.5 w-3.5" />
            <span>Color</span>
          </button>
        </Tooltip>

        <Tooltip label="Open Windows Snipping Tool" side="top">
          <button
            type="button"
            onClick={() => onSystemAction("snip")}
            className="ni-press flex flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-white/[0.04] py-2 text-[10px] font-medium text-white/75 transition-colors hover:bg-white/[0.1] hover:text-white"
          >
            <Scissors className="h-3.5 w-3.5" />
            <span>Snip</span>
          </button>
        </Tooltip>

        <Tooltip label="Lock Windows immediately" side="top">
          <button
            type="button"
            onClick={() => onSystemAction("lock")}
            className="ni-press flex flex-col items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-white/[0.04] py-2 text-[10px] font-medium text-white/75 transition-colors hover:bg-white/[0.1] hover:text-white"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Lock</span>
          </button>
        </Tooltip>

        <Tooltip
          label={confirmSleep ? "Click again to put PC to sleep" : "Put PC to sleep (2-step confirm)"}
          side="top"
        >
          <button
            type="button"
            onClick={() => {
              if (confirmSleep) {
                setConfirmSleep(false);
                onSystemAction("sleep");
              } else {
                setConfirmSleep(true);
              }
            }}
            className={`ni-press flex flex-col items-center justify-center gap-1 rounded-xl border py-2 text-[10px] font-medium transition-colors ${
              confirmSleep
                ? "border-[#ffb340]/50 bg-[#ffb340]/20 text-[#ffd07a]"
                : "border-white/[0.08] bg-white/[0.04] text-white/75 hover:bg-white/[0.1] hover:text-white"
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            <span>{confirmSleep ? "Sure?" : "Sleep"}</span>
          </button>
        </Tooltip>
      </div>
    </div>
  );
});
