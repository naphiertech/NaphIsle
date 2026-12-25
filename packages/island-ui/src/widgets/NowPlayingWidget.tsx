"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  SquareArrowRightUpIcon as ExternalLink,
  MusicNote2Icon as Music2,
  PauseIcon as Pause,
  PlayIcon as Play,
  RepeatIcon as Repeat,
  RepeatOneIcon as Repeat1,
  RefreshIcon as RotateCw,
  ShuffleIcon as Shuffle,
  SkipPreviousIcon as SkipBack,
  SkipNextIcon as SkipForward,
  VolumeLoudIcon as Volume2,
  VolumeCrossIcon as VolumeX,
} from "@solar-icons/react/bold-duotone";
import type { LyricLine, MediaState } from "@naphisle/island-core";
import { formatDuration } from "../time";
import { LIQUID_PILL_SPRING } from "../motion";
import { MediaServiceLogo } from "../AppIcon";
import { Tooltip } from "../Tooltip";

export interface NowPlayingWidgetProps {
  media: MediaState;
  onControl: (
    action: "play" | "pause" | "toggle" | "next" | "prev" | "shuffle" | "repeat"
  ) => void;
  onSeek: (positionSec: number) => void;
  onAppVolume: (volume: number, muted?: boolean) => void;
  onFocusApp: () => void;
  onSelectSession?: (sessionId: string) => void;
  onLyricsOffsetChange?: (offsetMs: number) => void;
  onRetryLyrics?: () => void;
}

function findActiveLyricIndex(lyrics: LyricLine[], positionMs: number): number {
  if (lyrics.length === 0) return -1;
  let active = -1;
  for (let i = 0; i < lyrics.length; i++) {
    if (lyrics[i]!.timeMs <= positionMs + 120) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

/**
 * Samples a muted ambient RGB tint from album artwork once per URL on a tiny 8x8 canvas.
 */
function useArtworkAmbientColor(artworkUrl: string | null): string | null {
  const [rgb, setRgb] = useState<string | null>(null);

  useEffect(() => {
    if (!artworkUrl) {
      setRgb(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 8;
        canvas.height = 8;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 8, 8);
        const data = ctx.getImageData(0, 0, 8, 8).data;
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const lum = data[i]! * 0.299 + data[i + 1]! * 0.587 + data[i + 2]! * 0.114;
          if (lum > 24 && lum < 235) {
            r += data[i]!;
            g += data[i + 1]!;
            b += data[i + 2]!;
            count += 1;
          }
        }
        if (count > 0) {
          setRgb(
            `${Math.round(r / count)}, ${Math.round(g / count)}, ${Math.round(b / count)}`
          );
        } else {
          setRgb(null);
        }
      } catch {
        setRgb(null);
      }
    };
    img.onerror = () => {
      if (!cancelled) setRgb(null);
    };
    img.src = artworkUrl;
    return () => {
      cancelled = true;
    };
  }, [artworkUrl]);

  return rgb;
}

export const NowPlayingWidget = React.memo(function NowPlayingWidget({
  media,
  onControl,
  onSeek,
  onAppVolume,
  onFocusApp,
  onSelectSession,
  onLyricsOffsetChange,
  onRetryLyrics,
}: NowPlayingWidgetProps) {
  const [showVolSlider, setShowVolSlider] = useState(false);
  const [showFullLyrics, setShowFullLyrics] = useState(false);
  const [livePosSec, setLivePosSec] = useState(media.positionSec);
  const [seekingPos, setSeekingPos] = useState<number | null>(null);
  const [dragAppVol, setDragAppVol] = useState<number | null>(null);
  const [localOffsetMs, setLocalOffsetMs] = useState<number | null>(null);
  const lastVolEmitRef = useRef<number>(0);
  const livePosRef = useRef<number>(media.positionSec);
  const lastTrackSigRef = useRef<string>(`${media.title}::${media.artist}`);
  const lastPlayingRef = useRef<boolean>(media.isPlaying);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);
  const ambientRgb = useArtworkAmbientColor(media.artworkUrl);

  livePosRef.current = livePosSec;

  // Smart re-anchoring: snap immediately on track/play-state change or real drift (> 1.25s),
  // avoiding 1-second rubber-banding while playing.
  useEffect(() => {
    if (seekingPos !== null) return;
    const trackSig = `${media.title}::${media.artist}`;
    const trackChanged = trackSig !== lastTrackSigRef.current;
    const playChanged = media.isPlaying !== lastPlayingRef.current;
    const drift = Math.abs(media.positionSec - livePosRef.current);

    if (trackChanged) {
      setLocalOffsetMs(null);
    }
    if (trackChanged || playChanged || !media.isPlaying || drift > 1.25) {
      setLivePosSec(media.positionSec);
    }
    lastTrackSigRef.current = trackSig;
    lastPlayingRef.current = media.isPlaying;
  }, [media.positionSec, media.title, media.artist, media.isPlaying, seekingPos]);

  useEffect(() => {
    setLocalOffsetMs(null);
  }, [media.lyricsOffsetMs]);

  useEffect(() => {
    setDragAppVol(null);
  }, [media.appVolume, media.appMuted]);

  // Smooth local 100ms interpolation while playing so runtime & synced lyrics hit right on the beat
  useEffect(() => {
    if (!media.isPlaying || !media.hasSession || media.isLive) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      setLivePosSec((prev) => {
        const next = prev + dt;
        return media.durationSec > 0 ? Math.min(media.durationSec, next) : next;
      });
    }, 100);
    return () => clearInterval(id);
  }, [media.isPlaying, media.hasSession, media.isLive, media.durationSec]);

  const effectivePos = seekingPos ?? livePosSec;
  const effectiveOffsetMs = localOffsetMs ?? media.lyricsOffsetMs ?? 0;
  const progress =
    media.durationSec > 0
      ? Math.min(100, Math.max(0, (effectivePos / media.durationSec) * 100))
      : 0;
  const remaining = Math.max(0, media.durationSec - effectivePos);

  const lyrics = media.lyrics ?? [];
  const hasSyncedLyrics = Boolean(media.lyricsSynced) && lyrics.length > 0;
  const lyricsStatus = media.lyricsStatus ?? (lyrics.length > 0 ? "ready" : "idle");
  const isLyricsLoading = lyricsStatus === "loading";
  const isLyricsError = lyricsStatus === "error";
  const lyricsSourceLabel = media.lyricsSource?.trim() || null;
  const platformName = media.sourceLabel || media.sourceApp || "media app";
  const canShuffle = media.hasSession && (media.canShuffle ?? true);
  const canRepeat = media.hasSession && (media.canRepeat ?? true);
  const canPrev = media.hasSession && (media.canPrev ?? true);
  const canNext = media.hasSession && (media.canNext ?? true);
  const canSeek = media.hasSession && (media.canSeek ?? true);
  const activeLyricIdx = useMemo(
    () =>
      hasSyncedLyrics
        ? findActiveLyricIndex(lyrics, Math.max(0, effectivePos * 1000 + effectiveOffsetMs))
        : -1,
    [hasSyncedLyrics, lyrics, effectivePos, effectiveOffsetMs]
  );
  const activeLine = activeLyricIdx >= 0 ? lyrics[activeLyricIdx] : null;

  const nudgeOffset = (deltaMs: number) => {
    const next = Math.max(-30_000, Math.min(30_000, effectiveOffsetMs + deltaMs));
    setLocalOffsetMs(next);
    onLyricsOffsetChange?.(next);
  };

  const resetOffset = () => {
    setLocalOffsetMs(0);
    onLyricsOffsetChange?.(0);
  };

  useEffect(() => {
    if (showFullLyrics && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({
        block: "center",
        behavior: "smooth",
      });
    }
  }, [showFullLyrics, activeLyricIdx]);

  const activeSessionId = media.activeSessionId || media.sourceApp;
  const activeSessions =
    (media.sessions?.length ?? 0) > 0
      ? media.sessions!
      : media.hasSession
        ? [
            {
              id: activeSessionId || "active-media",
              sourceKey: media.sourceKey ?? media.sourceApp ?? "media",
              sourceLabel: platformName,
              sourceIconUrl: media.sourceIconUrl ?? null,
              title: media.title,
              artist: media.artist,
              isPlaying: media.isPlaying,
            },
          ]
        : [];

  return (
    <div className="relative flex h-full w-full flex-col justify-between px-1 py-0.5">
      {/* Subtle adaptive album ambient wash */}
      {ambientRgb && media.hasSession && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-4 -left-4 h-28 w-44 rounded-full opacity-25 transition-opacity duration-500"
          style={{
            background: `radial-gradient(circle, rgba(${ambientRgb}, 0.72) 0%, transparent 72%)`,
          }}
        />
      )}

      {/* Active Media Source / Cross-Source Switcher Strip */}
      {activeSessions.length > 0 && (
        <div
          role={activeSessions.length > 1 ? "tablist" : undefined}
          aria-label="Active media sources"
          onWheel={(e) => e.stopPropagation()}
          className="ni-scroll relative z-10 -mt-0.5 mb-1 flex items-center gap-1 overflow-x-auto pb-0.5"
        >
          {activeSessions.map((sess) => {
            const isSelected = sess.id === activeSessionId || activeSessions.length === 1;
            const canSwitch = activeSessions.length > 1 && Boolean(onSelectSession);
            return (
              <button
                key={sess.id}
                type="button"
                role={activeSessions.length > 1 ? "tab" : undefined}
                aria-selected={activeSessions.length > 1 ? isSelected : undefined}
                title={
                  sess.title
                    ? `${sess.sourceLabel} — ${sess.title}`
                    : sess.sourceLabel
                }
                onClick={() => {
                  if (canSwitch && !isSelected) {
                    onSelectSession?.(sess.id);
                  }
                }}
                className={`ni-press flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors ${
                  isSelected
                    ? "bg-white/16 text-white ring-1 ring-white/20"
                    : sess.isPlaying
                      ? "bg-white/[0.06] text-white/75 hover:bg-white/12 hover:text-white"
                      : "bg-white/[0.04] text-white/48 hover:bg-white/10 hover:text-white/80"
                } ${canSwitch ? "cursor-pointer" : "cursor-default"}`}
              >
                <MediaServiceLogo
                  sourceKey={sess.sourceKey}
                  sourceLabel={sess.sourceLabel}
                  sourceIconUrl={sess.sourceIconUrl}
                  size={12}
                />
                <span className="max-w-[96px] truncate">{sess.sourceLabel}</span>
                {sess.isPlaying && (
                  <span
                    aria-label="Playing"
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#5dd879]"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Top row: Artwork + Title/Artist + Lyrics toggle + Animated Equalizer */}
      <div className="relative z-10 flex items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="relative h-10 w-10 shrink-0">
            <div
              className="h-10 w-10 overflow-hidden rounded-[9px] shadow-md ring-1 ring-white/10"
              style={{
                background: media.artworkUrl
                  ? undefined
                  : "linear-gradient(135deg, #273449 0%, #172030 55%, #0f172a 100%)",
              }}
            >
              {media.artworkUrl ? (
                <img
                  src={media.artworkUrl}
                  alt={media.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-white/45">
                  <Music2 className="h-4 w-4" />
                </div>
              )}
            </div>
            {media.hasSession && (
              <Tooltip label={media.sourceLabel || media.sourceApp || "Media"} side="bottom">
                <span className="absolute -right-1 -bottom-1 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#0a0a0a] shadow ring-1.5 ring-[#0a0a0a]">
                  <MediaServiceLogo
                    sourceKey={media.sourceKey ?? media.sourceApp}
                    sourceLabel={media.sourceLabel ?? media.sourceApp}
                    sourceIconUrl={media.sourceIconUrl}
                    size={14}
                  />
                </span>
              </Tooltip>
            )}
          </div>

          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold tracking-[-0.01em] text-white">
              {media.hasSession ? media.title : "Nothing playing"}
            </div>
            <div className="truncate text-[11px] text-white/50">
              {media.hasSession ? media.artist : "Start media in any Windows app"}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 pr-0.5">
          {media.hasSession && (
            <Tooltip
              label={
                lyrics.length > 0
                  ? showFullLyrics
                    ? "Compact lyrics"
                    : "Expand interactive lyrics"
                  : isLyricsLoading
                    ? "Searching lyrics..."
                    : isLyricsError
                      ? "Lyrics lookup timed out"
                      : "No lyrics found"
              }
              side="bottom"
            >
              <button
                type="button"
                aria-label={showFullLyrics ? "Hide expanded lyrics" : "Show lyrics"}
                onClick={() => setShowFullLyrics((v) => !v)}
                className={`ni-press flex h-6 w-6 items-center justify-center rounded-md ${
                  showFullLyrics
                    ? "bg-white/18 text-white"
                    : lyrics.length > 0
                      ? "text-white/65 hover:bg-white/10 hover:text-white"
                      : "text-white/25 hover:text-white/50"
                }`}
              >
                <Music2 className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          )}

          {/* 5-bar liquid equalizer */}
          <div aria-hidden="true" className="flex h-3.5 items-end gap-[2px]">
            {[0.4, 0.9, 0.65, 1, 0.5].map((restScale, idx) => (
              <span
                key={idx}
                className={`w-[2px] rounded-full bg-white/80 ${
                  media.isPlaying ? "ni-eq-bar" : ""
                }`}
                style={{
                  height: media.isPlaying ? "100%" : `${Math.round(restScale * 55)}%`,
                  animationDelay: `${idx * 0.13}s`,
                  opacity: media.isPlaying ? 0.9 : 0.3,
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Live Synced Lyrics Strip / Click-to-Seek Expanded Lyrics + Sync Nudge */}
      {media.hasSession && (
        <div
          onWheel={(e) => {
            if (showFullLyrics) e.stopPropagation();
          }}
          className={`relative z-10 flex flex-col justify-center overflow-hidden rounded-lg bg-white/[0.045] px-2.5 ${
            showFullLyrics ? "h-[68px] py-1" : "min-h-[24px] py-1"
          }`}
        >
          {showFullLyrics && lyrics.length > 0 ? (
            <div className="flex h-full flex-col gap-1">
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.07] pb-0.5">
                <span className="truncate text-[9.5px] font-medium tracking-wide text-white/45 uppercase">
                  {hasSyncedLyrics ? "Synced" : "Unsynced"}
                  {lyricsSourceLabel ? ` · ${lyricsSourceLabel}` : " Lyrics"}
                </span>
                <div className="flex shrink-0 items-center gap-1 tabular-nums">
                  {hasSyncedLyrics && onLyricsOffsetChange && (
                    <>
                      <Tooltip label="Delay lyrics (-0.5s)" side="top">
                        <button
                          type="button"
                          onClick={() => nudgeOffset(-500)}
                          className="ni-press rounded bg-white/[0.07] px-1.5 py-0.2 text-[9.5px] text-white/75 hover:bg-white/15 hover:text-white"
                        >
                          -0.5s
                        </button>
                      </Tooltip>
                      <Tooltip label="Click to reset sync offset" side="top">
                        <button
                          type="button"
                          onClick={resetOffset}
                          className={`ni-press rounded px-1 py-0.2 text-[9.5px] ${
                            effectiveOffsetMs !== 0
                              ? "bg-white/15 font-semibold text-white"
                              : "text-white/40 hover:text-white/75"
                          }`}
                        >
                          {effectiveOffsetMs === 0
                            ? "0.0s"
                            : `${effectiveOffsetMs > 0 ? "+" : ""}${(effectiveOffsetMs / 1000).toFixed(1)}s`}
                        </button>
                      </Tooltip>
                      <Tooltip label="Advance lyrics (+0.5s)" side="top">
                        <button
                          type="button"
                          onClick={() => nudgeOffset(500)}
                          className="ni-press rounded bg-white/[0.07] px-1.5 py-0.2 text-[9.5px] text-white/75 hover:bg-white/15 hover:text-white"
                        >
                          +0.5s
                        </button>
                      </Tooltip>
                    </>
                  )}
                  {onRetryLyrics && (
                    <Tooltip label="Refresh lyrics" side="top">
                      <button
                        type="button"
                        aria-label="Refresh lyrics"
                        onClick={onRetryLyrics}
                        className="ni-press flex h-4 w-4 items-center justify-center rounded text-white/40 hover:bg-white/12 hover:text-white"
                      >
                        <RotateCw className="h-2.5 w-2.5" />
                      </button>
                    </Tooltip>
                  )}
                </div>
              </div>

              <div className="ni-scroll flex flex-1 flex-col gap-0.5 overflow-y-auto pr-1">
                {lyrics.map((line, idx) => {
                  const isActive = hasSyncedLyrics && idx === activeLyricIdx;
                  const canSeek = hasSyncedLyrics && !media.isLive;
                  return (
                    <button
                      key={`${idx}-${line.timeMs}`}
                      ref={isActive ? activeLyricRef : null}
                      type="button"
                      disabled={!canSeek}
                      onClick={() => {
                        if (canSeek) {
                          const targetSec = Math.max(
                            0,
                            (line.timeMs - effectiveOffsetMs) / 1000
                          );
                          setLivePosSec(targetSec);
                          onSeek(targetSec);
                        }
                      }}
                      className={`truncate rounded px-1 py-0.5 text-left text-[10.5px] transition-colors ${
                        isActive
                          ? "font-semibold text-white"
                          : canSeek
                            ? "text-white/42 hover:bg-white/[0.06] hover:text-white/80"
                            : "text-white/68"
                      }`}
                    >
                      {line.text === "♪" ? "♪ · · ·" : line.text}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : hasSyncedLyrics && activeLine ? (
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={`${activeLyricIdx}-${activeLine.text}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className={`truncate text-[11px] font-medium ${
                  activeLine.text === "♪" ? "text-white/45" : "text-white/90"
                }`}
              >
                {activeLine.text === "♪" ? "♪ · · ·" : activeLine.text}
              </motion.p>
            </AnimatePresence>
          ) : hasSyncedLyrics ? (
            <p className="truncate text-[10.5px] text-white/40">
              ♪ Instrumental intro...
            </p>
          ) : lyrics.length > 0 ? (
            <button
              type="button"
              onClick={() => setShowFullLyrics(true)}
              className="truncate text-left text-[10.5px] text-white/50 hover:text-white/80"
            >
              Unsynced lyrics{lyricsSourceLabel ? ` (${lyricsSourceLabel})` : ""} · click ♪ to read
            </button>
          ) : isLyricsLoading ? (
            <p className="truncate text-[10.5px] text-white/40">
              Searching lyrics...
            </p>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-[10.5px] text-white/38">
                {isLyricsError ? "Lyrics lookup timed out" : "No lyrics found"}
              </p>
              {onRetryLyrics && (
                <button
                  type="button"
                  onClick={onRetryLyrics}
                  className="ni-press inline-flex shrink-0 items-center gap-1 rounded bg-white/[0.08] px-1.5 py-0.5 text-[9.5px] font-medium text-white/75 hover:bg-white/15 hover:text-white"
                >
                  <RotateCw className="h-2.5 w-2.5" />
                  Retry
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Middle row: Scrubber + timestamps */}
      <div className="relative z-10 flex items-center gap-2.5">
        <span className="w-8 text-[10.5px] text-white/50 tabular-nums">
          {media.isLive ? "LIVE" : formatDuration(effectivePos)}
        </span>
        <div className="group relative flex h-3.5 flex-1 items-center">
          <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-white/90 transition-[width] duration-200 ease-linear"
              style={{ width: `${media.isLive ? 100 : progress}%` }}
            />
          </div>
          {!media.isLive && media.durationSec > 0 && canSeek && (
            <input
              type="range"
              aria-label="Seek track"
              min={0}
              max={Math.round(media.durationSec)}
              value={Math.round(effectivePos)}
              onChange={(e) => {
                const val = Number(e.target.value);
                setSeekingPos(val);
                setLivePosSec(val);
              }}
              onPointerUp={() => {
                if (seekingPos !== null) {
                  onSeek(seekingPos);
                  setSeekingPos(null);
                }
              }}
              onKeyUp={() => {
                if (seekingPos !== null) {
                  onSeek(seekingPos);
                  setSeekingPos(null);
                }
              }}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          )}
        </div>
        <span className="w-9 text-right text-[10.5px] text-white/50 tabular-nums">
          {media.isLive ? "" : `-${formatDuration(remaining)}`}
        </span>
      </div>

      {/* Bottom row: Transport + App Volume + Popout */}
      <div className="relative z-10 flex items-center justify-between px-0.5">
        <div
          className="relative flex items-center"
          onMouseEnter={() => setShowVolSlider(true)}
          onMouseLeave={() => setShowVolSlider(false)}
        >
          <button
            type="button"
            aria-label={media.appMuted ? "Unmute app" : "Mute app"}
            onClick={() => onAppVolume(dragAppVol ?? media.appVolume, !media.appMuted)}
            className="ni-press flex h-7 w-7 items-center justify-center rounded-full text-white/65 hover:bg-white/10 hover:text-white"
          >
            {media.appMuted || (dragAppVol ?? media.appVolume) === 0 ? (
              <VolumeX className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
          </button>

          <AnimatePresence>
            {showVolSlider && (
              <motion.div
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: 66 }}
                exit={{ opacity: 0, width: 0 }}
                transition={LIQUID_PILL_SPRING}
                className="ml-1 flex items-center overflow-hidden"
              >
                <input
                  type="range"
                  aria-label="App volume"
                  min={0}
                  max={100}
                  value={media.appMuted ? 0 : (dragAppVol ?? media.appVolume)}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setDragAppVol(next);
                    const now = performance.now();
                    if (now - lastVolEmitRef.current >= 40) {
                      lastVolEmitRef.current = now;
                      onAppVolume(next, false);
                    }
                  }}
                  onPointerUp={() => {
                    if (dragAppVol !== null) {
                      onAppVolume(dragAppVol, false);
                    }
                  }}
                  onPointerCancel={() => setDragAppVol(null)}
                  className="h-1 w-14 cursor-pointer accent-white"
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <Tooltip
          label={
            !media.hasSession
              ? "Shuffle"
              : !canShuffle
                ? `Shuffle isn't supported by ${platformName}`
                : media.shuffle
                  ? "Shuffle on"
                  : "Shuffle"
          }
          side="bottom"
        >
          <button
            type="button"
            aria-label="Shuffle"
            aria-disabled={!canShuffle}
            onClick={() => {
              if (canShuffle) onControl("shuffle");
            }}
            className={`flex h-7 w-7 items-center justify-center rounded-full ${
              !canShuffle
                ? "cursor-not-allowed text-white/20"
                : media.shuffle
                  ? "ni-press text-white hover:bg-white/10"
                  : "ni-press text-white/45 hover:bg-white/10 hover:text-white/80"
            }`}
          >
            <Shuffle className="h-3.5 w-3.5" />
          </button>
        </Tooltip>

        <Tooltip
          label={!canPrev && media.hasSession ? "Previous unavailable" : "Previous"}
          side="bottom"
        >
          <button
            type="button"
            aria-label="Previous track"
            aria-disabled={!canPrev}
            onClick={() => {
              if (canPrev) onControl("prev");
            }}
            className={`flex h-7 w-7 items-center justify-center rounded-full ${
              !canPrev
                ? "cursor-not-allowed text-white/20"
                : "ni-press text-white/80 hover:bg-white/10 hover:text-white"
            }`}
          >
            <SkipBack className="h-4 w-4" />
          </button>
        </Tooltip>

        <Tooltip label={media.isPlaying ? "Pause" : "Play"} side="bottom">
          <button
            type="button"
            aria-label={media.isPlaying ? "Pause" : "Play"}
            onClick={() => onControl("toggle")}
            className="ni-press flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#0a0a0a] shadow hover:bg-white/90"
          >
            {media.isPlaying ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="ml-0.5 h-3.5 w-3.5" />
            )}
          </button>
        </Tooltip>

        <Tooltip
          label={!canNext && media.hasSession ? "Next unavailable" : "Next"}
          side="bottom"
        >
          <button
            type="button"
            aria-label="Next track"
            aria-disabled={!canNext}
            onClick={() => {
              if (canNext) onControl("next");
            }}
            className={`flex h-7 w-7 items-center justify-center rounded-full ${
              !canNext
                ? "cursor-not-allowed text-white/20"
                : "ni-press text-white/80 hover:bg-white/10 hover:text-white"
            }`}
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </Tooltip>

        <Tooltip
          label={
            !media.hasSession
              ? "Repeat"
              : !canRepeat
                ? `Repeat isn't supported by ${platformName}`
                : media.repeat === "one"
                  ? "Repeat one"
                  : media.repeat === "all"
                    ? "Repeat all"
                    : "Repeat off"
          }
          side="bottom"
        >
          <button
            type="button"
            aria-label="Repeat"
            aria-disabled={!canRepeat}
            onClick={() => {
              if (canRepeat) onControl("repeat");
            }}
            className={`flex h-7 w-7 items-center justify-center rounded-full ${
              !canRepeat
                ? "cursor-not-allowed text-white/20"
                : media.repeat !== "off"
                  ? "ni-press text-white hover:bg-white/10"
                  : "ni-press text-white/45 hover:bg-white/10 hover:text-white/80"
            }`}
          >
            {media.repeat === "one" ? (
              <Repeat1 className="h-3.5 w-3.5" />
            ) : (
              <Repeat className="h-3.5 w-3.5" />
            )}
          </button>
        </Tooltip>

        <Tooltip
          label={media.hasSession ? `Open on ${platformName}` : "Open media player"}
          side="bottom"
        >
          <button
            type="button"
            aria-label={media.hasSession ? `Open on ${platformName}` : "Open media player"}
            aria-disabled={!media.hasSession}
            onClick={() => {
              if (media.hasSession) onFocusApp();
            }}
            className={`flex h-7 w-7 items-center justify-center rounded-full ${
              !media.hasSession
                ? "cursor-not-allowed text-white/20"
                : "ni-press text-white/55 hover:bg-white/10 hover:text-white"
            }`}
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
      </div>
    </div>
  );
});
