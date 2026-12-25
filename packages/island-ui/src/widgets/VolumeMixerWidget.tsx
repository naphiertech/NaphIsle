"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AltArrowDownIcon as ChevronDown,
  AltArrowLeftIcon as ChevronLeft,
  AltArrowRightIcon as ChevronRight,
  MicrophoneIcon as Mic,
  MicrophoneOffIcon as MicOff,
  VolumeLoudIcon as Volume2,
  VolumeCrossIcon as VolumeX,
} from "@solar-icons/react/bold-duotone";
import type { AudioAppSession, AudioState } from "@naphisle/island-core";
import { Tooltip } from "../Tooltip";

export interface VolumeMixerWidgetProps {
  audio: AudioState;
  wide?: boolean;
  onMasterChange: (volume: number, muted?: boolean) => void;
  onInputChange: (volume: number, muted?: boolean) => void;
  onAppChange: (sessionId: string, volume: number, muted?: boolean) => void;
  onDeviceChange: (deviceId: string) => void;
}

const APP_ICON_STYLES: Record<string, { bg: string; label: string }> = {
  system: { bg: "#3f3f46", label: "S" },
  spotify: { bg: "#1db954", label: "♫" },
  chrome: { bg: "#fbbc05", label: "C" },
  discord: { bg: "#5865f2", label: "D" },
  steam: { bg: "#1b2838", label: "St" },
};

const TICK_COUNT = 26;

export const VolumeMixerWidget = React.memo(function VolumeMixerWidget({
  audio,
  wide = false,
  onMasterChange,
  onInputChange,
  onAppChange,
  onDeviceChange,
}: VolumeMixerWidgetProps) {
  const [deviceMenuOpen, setDeviceMenuOpen] = useState(false);
  const [mode, setMode] = useState<"output" | "input">("output");
  const [dragLevel, setDragLevel] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const [hoveredSessionId, setHoveredSessionId] = useState<string | null>(null);
  const dialRef = useRef<HTMLDivElement | null>(null);
  const lastEmitRef = useRef<number>(0);

  const hoveredSession = useMemo(
    () =>
      hoveredSessionId
        ? audio.sessions.find((s) => s.id === hoveredSessionId) ?? null
        : null,
    [audio.sessions, hoveredSessionId]
  );

  const pageSize = wide ? 7 : 5;
  const totalPages = Math.max(1, Math.ceil(audio.sessions.length / pageSize));
  const clampedPage = Math.min(page, totalPages - 1);

  useEffect(() => {
    if (page !== clampedPage) {
      setPage(clampedPage);
    }
  }, [page, clampedPage]);

  const visibleSessions = useMemo(() => {
    const start = clampedPage * pageSize;
    return audio.sessions.slice(start, start + pageSize);
  }, [audio.sessions, clampedPage, pageSize]);

  const backendLevel = mode === "output" ? audio.masterVolume : audio.inputVolume;
  const activeMuted = mode === "output" ? audio.masterMuted : audio.inputMuted;
  const activeLevel = dragLevel ?? backendLevel;

  const emitActiveLevel = (vol: number, muted?: boolean, force = false) => {
    const clamped = Math.max(0, Math.min(100, Math.round(vol)));
    const now = performance.now();
    if (!force && now - lastEmitRef.current < 40) return;
    lastEmitRef.current = now;
    if (mode === "output") {
      onMasterChange(clamped, muted);
    } else {
      onInputChange(clamped, muted);
    }
  };

  const updateFromPointer = (clientX: number, clientY: number, force = false) => {
    const rect = dialRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const angleRad = Math.atan2(clientY - cy, clientX - cx);
    let deg = (angleRad * 180) / Math.PI + 90;
    if (deg < 0) deg += 360;
    const shifted = (deg + 135) % 360;
    const clampedDeg =
      shifted > 270 ? (shifted >= 315 ? 0 : 270) : Math.max(0, shifted);
    const vol = Math.round((clampedDeg / 270) * 100);
    setDragLevel(vol);
    emitActiveLevel(vol, false, force);
  };

  const handleDialPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromPointer(e.clientX, e.clientY, true);
  };

  const handleDialPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    updateFromPointer(e.clientX, e.clientY, false);
  };

  const handleDialPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragLevel !== null) {
      emitActiveLevel(dragLevel, false, true);
      setDragLevel(null);
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const dialAngle = -135 + ((activeMuted ? 0 : activeLevel) / 100) * 270;
  const activeDevice =
    audio.devices.find((d) => d.id === audio.activeDeviceId) ?? audio.devices[0];

  return (
    <div className="flex h-full w-full items-stretch gap-3 px-1 py-0.5">
      {/* Left: Tactile Rotary Master Dial */}
      <div className="flex w-[110px] shrink-0 flex-col items-center justify-center gap-2">
        <div
          ref={dialRef}
          role="slider"
          aria-label={mode === "output" ? "Master volume" : "Microphone input volume"}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={activeMuted ? 0 : activeLevel}
          tabIndex={0}
          onPointerDown={handleDialPointerDown}
          onPointerMove={handleDialPointerMove}
          onPointerUp={handleDialPointerUp}
          onPointerCancel={handleDialPointerUp}
          onWheel={(e) => {
            e.stopPropagation();
            const next = Math.max(
              0,
              Math.min(100, activeLevel + (e.deltaY < 0 ? 4 : -4))
            );
            emitActiveLevel(next, false, true);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp" || e.key === "ArrowRight") {
              emitActiveLevel(activeLevel + 5, false, true);
            } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
              emitActiveLevel(activeLevel - 5, false, true);
            }
          }}
          className="relative flex h-[92px] w-[92px] cursor-grab items-center justify-center active:cursor-grabbing"
        >
          <svg
            viewBox="0 0 100 100"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            {Array.from({ length: TICK_COUNT }).map((_, i) => {
              const frac = i / (TICK_COUNT - 1);
              const deg = -225 + frac * 270;
              const rad = (deg * Math.PI) / 180;
              const r1 = 42;
              const r2 = 47;
              const x1 = 50 + r1 * Math.cos(rad);
              const y1 = 50 + r1 * Math.sin(rad);
              const x2 = 50 + r2 * Math.cos(rad);
              const y2 = 50 + r2 * Math.sin(rad);
              const lit = !activeMuted && frac * 100 <= activeLevel + 1;
              return (
                <line
                  key={i}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={lit ? "rgba(255,255,255,0.88)" : "rgba(255,255,255,0.18)"}
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              );
            })}
          </svg>

          <div
            className="relative flex h-[62px] w-[62px] items-center justify-center rounded-full border border-white/10 bg-gradient-to-b from-[#232326] to-[#121214] shadow-[inset_0_1px_1px_rgba(255,255,255,0.12),0_4px_12px_rgba(0,0,0,0.5)]"
            style={{ transform: `rotate(${dialAngle}deg)` }}
          >
            <span className="absolute top-2 h-3 w-[2px] rounded-full bg-white/90" />
          </div>
        </div>

        <button
          type="button"
          aria-label={activeMuted ? "Unmute" : "Mute"}
          onClick={() => emitActiveLevel(activeLevel, !activeMuted, true)}
          className="ni-press flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-medium text-white/85 tabular-nums hover:bg-white/10"
        >
          {mode === "output" ? (
            activeMuted || activeLevel === 0 ? (
              <VolumeX className="h-3.5 w-3.5 text-white/45" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-white/75" />
            )
          ) : activeMuted || activeLevel === 0 ? (
            <MicOff className="h-3.5 w-3.5 text-[#ff7b72]" />
          ) : (
            <Mic className="h-3.5 w-3.5 text-[#5dd879]" />
          )}
          <span>{activeMuted ? 0 : activeLevel}</span>
        </button>
      </div>

      {/* Right: Device Bar + Paged Unlimited Per-App LED Faders */}
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div className="flex items-center justify-between gap-1">
          {/* Hover readout or Pager */}
          <div className="flex min-w-0 items-center gap-1">
            {hoveredSession ? (
              <span className="truncate text-[10.5px] font-medium text-white/75 tabular-nums">
                {hoveredSession.name}{" "}
                <span className="text-white/40">
                  {hoveredSession.muted ? "Muted" : `${hoveredSession.volume}%`}
                </span>
              </span>
            ) : totalPages > 1 ? (
              <div className="flex items-center gap-0.5 rounded-full bg-white/[0.06] px-1 py-0.5">
                <button
                  type="button"
                  aria-label="Previous apps page"
                  disabled={clampedPage === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="ni-press flex h-4 w-4 items-center justify-center rounded-full text-white/70 hover:bg-white/12 hover:text-white disabled:opacity-30"
                >
                  <ChevronLeft className="h-3 w-3" />
                </button>
                <span className="px-1 text-[9.5px] font-medium text-white/55 tabular-nums">
                  {clampedPage + 1}/{totalPages}
                </span>
                <button
                  type="button"
                  aria-label="Next apps page"
                  disabled={clampedPage >= totalPages - 1}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  className="ni-press flex h-4 w-4 items-center justify-center rounded-full text-white/70 hover:bg-white/12 hover:text-white disabled:opacity-30"
                >
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <span className="text-[10px] text-white/35">
                {audio.sessions.length > 0 ? `${audio.sessions.length} apps` : ""}
              </span>
            )}
          </div>

          {/* Device selector + Output/Input toggles */}
          <div className="flex shrink-0 items-center gap-1">
            <div className="relative">
              <button
                type="button"
                onClick={() => setDeviceMenuOpen((v) => !v)}
                className="ni-press flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-white/70 hover:bg-white/10 hover:text-white"
              >
                <span className="max-w-[105px] truncate">
                  {activeDevice?.name ?? "Speakers"}
                </span>
                <ChevronDown className="h-3 w-3 opacity-65" />
              </button>
              {deviceMenuOpen && (
                <div className="absolute top-full right-0 z-30 mt-1 w-48 rounded-xl border border-white/12 bg-[#161618] p-1 shadow-2xl">
                  {audio.devices.map((dev) => (
                    <button
                      key={dev.id}
                      type="button"
                      onClick={() => {
                        onDeviceChange(dev.id);
                        setDeviceMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2 py-1 text-left text-[11px] ${
                        dev.id === audio.activeDeviceId
                          ? "bg-white/12 font-medium text-white"
                          : "text-white/65 hover:bg-white/[0.06] hover:text-white"
                      }`}
                    >
                      <span className="truncate">{dev.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <Tooltip label="Output speakers" side="bottom">
              <button
                type="button"
                aria-label="Output volume"
                onClick={() => {
                  setDragLevel(null);
                  setMode("output");
                }}
                className={`ni-press flex h-6 w-6 items-center justify-center rounded-full ${
                  mode === "output"
                    ? "bg-white/15 text-white"
                    : "text-white/45 hover:text-white"
                }`}
              >
                <Volume2 className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
            <Tooltip label="Microphone input" side="bottom">
              <button
                type="button"
                aria-label="Input microphone"
                onClick={() => {
                  setDragLevel(null);
                  setMode("input");
                }}
                className={`ni-press flex h-6 w-6 items-center justify-center rounded-full ${
                  mode === "input"
                    ? "bg-white/15 text-white"
                    : "text-white/45 hover:text-white"
                }`}
              >
                <Mic className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Per-App Vertical LED Faders */}
        <div
          onWheel={(e) => {
            if (totalPages > 1 && Math.abs(e.deltaX) > 12) {
              e.stopPropagation();
              setPage((p) =>
                e.deltaX > 0
                  ? Math.min(totalPages - 1, p + 1)
                  : Math.max(0, p - 1)
              );
            }
          }}
          className="flex flex-1 items-end justify-around gap-1.5 pt-2"
        >
          {visibleSessions.length > 0 ? (
            visibleSessions.map((session) => (
              <AppFaderColumn
                key={session.id}
                session={session}
                onHover={(s) => setHoveredSessionId(s?.id ?? null)}
                onChange={(vol, muted) => onAppChange(session.id, vol, muted)}
              />
            ))
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[11px] text-white/38">
              Play audio in any app to control its volume here.
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

function AppFaderColumn({
  session,
  onHover,
  onChange,
}: {
  session: AudioAppSession;
  onHover: (session: AudioAppSession | null) => void;
  onChange: (volume: number, muted?: boolean) => void;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [localVol, setLocalVol] = useState<number | null>(null);
  const lastEmitRef = useRef<number>(0);

  useEffect(() => {
    setLocalVol(null);
  }, [session.volume]);

  const effectiveVol = localVol ?? session.volume;
  const bars = 10;
  const activeBars = session.muted ? 0 : Math.round((effectiveVol / 100) * bars);
  const isAudible = !session.muted && session.peak > 0.015;
  const iconStyle = APP_ICON_STYLES[session.iconKey] ?? {
    bg: "#27272a",
    label: session.name.slice(0, 2),
  };

  const commitY = (clientY: number, force = false) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return;
    const ratio = 1 - (clientY - rect.top) / rect.height;
    const next = Math.max(0, Math.min(100, Math.round(ratio * 100)));
    setLocalVol(next);
    const now = performance.now();
    if (force || now - lastEmitRef.current >= 40) {
      lastEmitRef.current = now;
      onChange(next, false);
    }
  };

  return (
    <div
      className="flex shrink-0 flex-col items-center gap-1.5"
      onMouseEnter={() => onHover(session)}
      onMouseLeave={() => onHover(null)}
    >
      <div
        ref={trackRef}
        role="slider"
        aria-label={`${session.name} volume`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={session.muted ? 0 : effectiveVol}
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          commitY(e.clientY, true);
        }}
        onPointerMove={(e) => {
          if (e.buttons !== 1) return;
          commitY(e.clientY, false);
        }}
        onPointerUp={(e) => {
          if (localVol !== null) {
            onChange(localVol, false);
            setLocalVol(null);
          }
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onPointerCancel={() => setLocalVol(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowRight") {
            e.preventDefault();
            onChange(Math.min(100, effectiveVol + 5), false);
          } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
            e.preventDefault();
            onChange(Math.max(0, effectiveVol - 5), false);
          }
        }}
        onWheel={(e) => {
          e.stopPropagation();
          const next = Math.max(
            0,
            Math.min(100, effectiveVol + (e.deltaY < 0 ? 8 : -8))
          );
          setLocalVol(next);
          onChange(next, false);
        }}
        className="flex h-[82px] w-7 cursor-ns-resize flex-col justify-between py-0.5"
      >
        {Array.from({ length: bars }).map((_, idx) => {
          const barIndexFromBottom = bars - idx;
          const lit = barIndexFromBottom <= activeBars;
          return (
            <div key={idx} className="flex items-center justify-center gap-0.5">
              <span
                className={`h-[3px] w-2 rounded-full transition-colors duration-100 ${
                  lit
                    ? isAudible && barIndexFromBottom === activeBars
                      ? "bg-[#5dd879]"
                      : "bg-white/90"
                    : "bg-white/15"
                }`}
              />
              <span
                className={`h-[3px] w-2 rounded-full transition-colors duration-100 ${
                  lit
                    ? isAudible && barIndexFromBottom === activeBars
                      ? "bg-[#5dd879]"
                      : "bg-white/90"
                    : "bg-white/15"
                }`}
              />
            </div>
          );
        })}
      </div>

      <div className="relative flex flex-col items-center">
        <Tooltip
          label={`${session.name} · ${session.muted ? "Muted" : `${effectiveVol}%`} (click to ${session.muted ? "unmute" : "mute"})`}
          side="bottom"
        >
          <button
            type="button"
            onClick={() => onChange(effectiveVol, !session.muted)}
            className={`ni-press relative flex h-6 w-6 items-center justify-center overflow-hidden rounded-[7px] text-[9.5px] font-bold text-white shadow ${
              session.muted ? "opacity-35 grayscale" : ""
            }`}
            style={{
              backgroundColor: session.iconDataUrl
                ? "rgba(255,255,255,0.09)"
                : session.iconKey === "system"
                  ? "#27272a"
                  : iconStyle.bg,
            }}
          >
            {session.iconDataUrl ? (
              <img
                src={session.iconDataUrl}
                alt={session.name}
                className="h-4.5 w-4.5 object-contain"
              />
            ) : session.iconKey === "system" ? (
              <Volume2 className="h-3.5 w-3.5 text-white/85" />
            ) : (
              iconStyle.label
            )}
          </button>
        </Tooltip>
        {isAudible && (
          <span
            aria-hidden="true"
            className="mt-0.5 h-1 w-1 rounded-full bg-[#5dd879]"
          />
        )}
      </div>
    </div>
  );
}
