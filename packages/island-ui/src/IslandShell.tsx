"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import {
  AlarmIcon as Alarm,
  BatteryChargeIcon as BatteryCharging,
  BatteryFullIcon as BatteryFull,
  BatteryLowIcon as BatteryLow,
  BluetoothIcon as Bluetooth,
  CupHotIcon as Coffee,
  CpuIcon as Cpu,
  FolderOpenIcon as FolderOpen,
  InboxIcon as Inbox,
  KeyboardIcon as Keyboard,
  PipetteIcon as Pipette,
  SunIcon as Sun,
  VolumeLoudIcon as Volume2,
  VolumeCrossIcon as VolumeX,
} from "@solar-icons/react/bold-duotone";
import type {
  AudioState,
  AutoHideState,
  ClipboardItem,
  CodingAgentsState,
  FocusTimerState,
  InboxNotification,
  IslandBackendAdapter,
  LiveHudEvent,
  MediaState,
  NaphIsleSettings,
  NoteItem,
  PinnedFile,
  PreviewRequest,
  PrivacyDotsState,
  QuickControlsState,
  SystemVitalsState,
  WeatherCityResult,
  WeatherState,
  WidgetId,
} from "@naphisle/island-core";
import {
  DEFAULT_SETTINGS,
  WIDGET_META,
  createDemoAudioState,
  createDemoCodingAgents,
  createDemoMediaState,
  createDemoQuickControls,
  createDemoSystemVitals,
  createDemoWeatherState,
} from "@naphisle/island-core";
import { formatDuration } from "./time";
import {
  BANNER_PEEK_VARIANTS,
  LIQUID_ISLAND_SPRING,
  LIQUID_PILL_SPRING,
  RAIL_CAPSULE_SPRING,
  WIDGET_DIRECTIONAL_VARIANTS,
  computeWidgetSlideDirection,
  crispTransformTemplate,
  type WidgetSlideCustom,
} from "./motion";
import { islandAudio } from "./sound";
import { AppIcon, MediaServiceLogo } from "./AppIcon";
import { Tooltip } from "./Tooltip";
import { PreviewModal } from "./PreviewModal";
import {
  classifyLiveHudPriority,
  evaluateActiveEventPeek,
  formatFirstLaunchWelcomeMessage,
  resolvePeekClickWidget,
  shouldTriggerFirstLaunchPeek,
} from "./peek-policy";
import {
  computeIdlePillBounds,
  formatIdleClockLabel,
  formatIdleDateLabel,
  resolveIdlePillSlots,
  resolveIdleSlotClickWidget,
  type ResolvedIdleSlot,
} from "./idle-pill";
import { ClockWidget } from "./widgets/ClockWidget";
import { NowPlayingWidget } from "./widgets/NowPlayingWidget";
import { FocusTimerWidget } from "./widgets/FocusTimerWidget";
import { NotesWidget } from "./widgets/NotesWidget";
import { InboxWidget } from "./widgets/InboxWidget";
import { ClipboardWidget } from "./widgets/ClipboardWidget";
import { VolumeMixerWidget } from "./widgets/VolumeMixerWidget";
import { QuickControlsWidget } from "./widgets/QuickControlsWidget";
import {
  WeatherConditionIcon,
  WeatherWidget,
  formatWeatherTemp,
} from "./widgets/WeatherWidget";
import { SystemVitalsWidget } from "./widgets/SystemVitalsWidget";
import { CodingAgentsWidget } from "./widgets/CodingAgentsWidget";
import { FilesWidget } from "./widgets/FilesWidget";

export interface IslandShellProps {
  adapter: IslandBackendAdapter;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  activeWidget: WidgetId;
  onActiveWidgetChange: (widget: WidgetId) => void;
  onOpenSettings?: () => void;
  hideState?: AutoHideState;
  isHidden?: boolean;
  onEventPeekChange?: (peeking: boolean) => void;
  enableDemoAudio?: boolean;
  className?: string;
}

const DEFAULT_HIDE_STATE: AutoHideState = {
  mode: "visible",
  focusAssistQuiet: false,
};

const EXPANDED_DIMENSIONS = {
  standard: { width: 420, height: 210 },
  wide: { width: 556, height: 210 },
  tall: { width: 420, height: 280 },
} as const;

export const MIN_PILL_WIDTH = 148;
export const MIN_PILL_HEIGHT = 28;
export const MAX_CANVAS_PILL_WIDTH = 560;
export const MAX_CANVAS_PILL_HEIGHT = 300;

function formatPrivacyHudVerb(device: "mic" | "cam" | "both"): string {
  if (device === "both") return "is using your camera & mic";
  if (device === "cam") return "is using your camera";
  return "is using your microphone";
}

export function computeLiveHudDims(hud: LiveHudEvent | null): { width: number; height: number } | null {
  if (!hud) return null;
  if (hud.kind === "volume" || hud.kind === "brightness") {
    return { width: 236, height: 34 };
  }
  if (hud.kind === "lock-key") {
    return { width: 204, height: 34 };
  }
  if (hud.kind === "privacy") {
    const sentenceLen = hud.appName.length + 1 + formatPrivacyHudVerb(hud.device).length;
    const raw = 60 + sentenceLen * 6.3 + (hud.device === "both" ? 12 : 0);
    const snapped = Math.max(256, Math.min(392, Math.ceil(raw / 4) * 4));
    return { width: snapped, height: 34 };
  }
  if (hud.kind === "focus-complete") {
    return { width: 288, height: 36 };
  }
  return { width: 268, height: 36 };
}

export function computeIslandTargetBounds(input: {
  expanded: boolean;
  size: NaphIsleSettings["size"];
  shape: NaphIsleSettings["shape"];
  bannerDims: { width: number; height: number } | null;
  isEyedropperActive?: boolean;
  liveHudDims?: { width: number; height: number } | null;
  hasVolumeHud?: boolean;
  welcomePeekDims?: { width: number; height: number } | null;
  isDragOver: boolean;
  mediaIsPlaying: boolean;
  mediaTitle: string;
  mediaArtist: string;
  hasActivity: boolean;
  idleDims?: { width: number; height: number } | null;
}): { width: number; height: number } {
  let dims: { width: number; height: number };
  if (input.expanded) {
    dims = EXPANDED_DIMENSIONS[input.size];
  } else if (input.isDragOver) {
    dims = { width: 292, height: 54 };
  } else if (input.bannerDims) {
    dims = input.bannerDims;
  } else if (input.isEyedropperActive) {
    dims = { width: 228, height: 36 };
  } else if (input.liveHudDims) {
    dims = input.liveHudDims;
  } else if (input.hasVolumeHud) {
    dims = { width: 236, height: 34 };
  } else if (input.welcomePeekDims) {
    dims = input.welcomePeekDims;
  } else if (input.mediaIsPlaying && Boolean(input.mediaTitle)) {
    const labelLen =
      input.mediaTitle.length + (input.mediaArtist ? input.mediaArtist.length + 3 : 0);
    const dynamicWidth = Math.max(256, Math.min(348, Math.round(112 + labelLen * 6.2)));
    dims = { width: dynamicWidth, height: 36 };
  } else if (input.idleDims) {
    dims = input.idleDims;
  } else if (input.shape === "floating") {
    dims = input.hasActivity ? { width: 212, height: 34 } : { width: 156, height: 30 };
  } else {
    dims = input.hasActivity ? { width: 220, height: 34 } : { width: 172, height: 30 };
  }

  return {
    width: Math.max(MIN_PILL_WIDTH, Math.min(MAX_CANVAS_PILL_WIDTH, dims.width)),
    height: Math.max(MIN_PILL_HEIGHT, Math.min(MAX_CANVAS_PILL_HEIGHT, dims.height)),
  };
}

function NotchEar({
  side,
  color,
  edge,
}: {
  side: "start" | "end";
  color: string;
  edge: NaphIsleSettings["edge"];
}) {
  const isHorizontal = edge === "top" || edge === "bottom";
  const flipX = side === "start";
  const flipY = edge === "bottom" || edge === "right";

  if (!isHorizontal) {
    return null;
  }

  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      aria-hidden="true"
      style={{
        display: "block",
        flexShrink: 0,
        transform: `scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})`,
        marginLeft: side === "end" ? -1 : 0,
        marginRight: side === "start" ? -1 : 0,
        pointerEvents: "none",
      }}
    >
      <path d="M0 0 H16 C7.163 0 0 7.163 0 16 Z" fill={color} />
    </svg>
  );
}

function ClosedPillClock({
  timeFormat,
}: {
  timeFormat: NaphIsleSettings["idlePill"]["timeFormat"];
}) {
  const [label, setLabel] = useState(() => formatIdleClockLabel(Date.now(), timeFormat));
  useEffect(() => {
    setLabel(formatIdleClockLabel(Date.now(), timeFormat));
    const id = setInterval(() => {
      setLabel(formatIdleClockLabel(Date.now(), timeFormat));
    }, 10_000);
    return () => clearInterval(id);
  }, [timeFormat]);
  return <span className="tabular-nums">{label}</span>;
}

function ClosedPillDate() {
  const [label, setLabel] = useState(() => formatIdleDateLabel(Date.now()));
  useEffect(() => {
    setLabel(formatIdleDateLabel(Date.now()));
    const id = setInterval(() => {
      setLabel(formatIdleDateLabel(Date.now()));
    }, 60_000);
    return () => clearInterval(id);
  }, []);
  return <span>{label}</span>;
}

export function IslandShell({
  adapter,
  expanded,
  onExpandedChange,
  activeWidget,
  onActiveWidgetChange,
  onOpenSettings,
  hideState = DEFAULT_HIDE_STATE,
  isHidden = false,
  onEventPeekChange,
  enableDemoAudio = false,
  className = "",
}: IslandShellProps) {
  const isDesktop = adapter.mode === "desktop";
  const [settings, setSettings] = useState<NaphIsleSettings>(DEFAULT_SETTINGS);
  const [media, setMedia] = useState<MediaState>(() =>
    isDesktop
      ? {
          hasSession: false,
          title: "",
          artist: "",
          album: "",
          sourceApp: "",
          artworkUrl: null,
          isPlaying: false,
          isLive: false,
          positionSec: 0,
          durationSec: 0,
          shuffle: false,
          repeat: "off",
          appVolume: 100,
          appMuted: false,
          lyrics: [],
          lyricsSynced: false,
        }
      : createDemoMediaState()
  );
  const [audio, setAudio] = useState<AudioState>(() =>
    isDesktop
      ? {
          masterVolume: 70,
          masterMuted: false,
          inputVolume: 85,
          inputMuted: false,
          activeDeviceId: "default",
          devices: [],
          sessions: [],
        }
      : createDemoAudioState()
  );
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [notifications, setNotifications] = useState<InboxNotification[]>([]);
  const [clipboard, setClipboard] = useState<{ items: ClipboardItem[]; paused: boolean }>({
    items: [],
    paused: false,
  });
  const [files, setFiles] = useState<PinnedFile[]>([]);
  const [agents, setAgents] = useState<CodingAgentsState>(() =>
    isDesktop
      ? { activePrompt: null, sessions: [], usage: [], bridgePort: null }
      : createDemoCodingAgents()
  );
  const [privacy, setPrivacy] = useState<PrivacyDotsState>({
    micActive: false,
    micApps: [],
    camActive: false,
    camApps: [],
  });
  const [controls, setControls] = useState<QuickControlsState>(() =>
    isDesktop
      ? {
          keepAwakeActive: false,
          keepAwakeUntilMs: null,
          keepAwakeDurationMin: null,
          brightnessSupported: false,
          brightness: 70,
          wifiSupported: false,
          wifiEnabled: false,
          bluetoothSupported: false,
          bluetoothEnabled: false,
          micMuted: false,
          eyedropperActive: false,
          eyedropperHex: null,
          lastPickedHex: null,
        }
      : createDemoQuickControls()
  );
  const [weather, setWeather] = useState<WeatherState>(() =>
    isDesktop
      ? {
          status: "unconfigured",
          city: "",
          region: "",
          tempC: 0,
          feelsLikeC: 0,
          highC: 0,
          lowC: 0,
          humidity: 0,
          windKmh: 0,
          weatherCode: 0,
          conditionLabel: "",
          isDay: true,
          hourly: [],
          updatedAt: null,
          errorMessage: null,
        }
      : createDemoWeatherState()
  );
  const [vitals, setVitals] = useState<SystemVitalsState>(() =>
    isDesktop
      ? {
          cpuPercent: 0,
          ramUsedGb: 0,
          ramTotalGb: 0,
          ramPercent: 0,
          netDownKbps: 0,
          netUpKbps: 0,
          batteryPresent: false,
          batteryPercent: null,
          batteryCharging: false,
          cpuHistory: [],
          ramHistory: [],
          netHistory: [],
          topProcesses: [],
          timestamp: 0,
        }
      : createDemoSystemVitals()
  );

  const [banner, setBanner] = useState<InboxNotification | null>(null);
  const [liveHud, setLiveHud] = useState<LiveHudEvent | null>(null);
  const [mediaPeekActive, setMediaPeekActive] = useState(false);
  const [welcomePeekMessage, setWelcomePeekMessage] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [osFileDrag, setOsFileDrag] = useState<{ active: boolean; count: number }>({
    active: false,
    count: 0,
  });
  const [modalPreview, setModalPreview] = useState<PreviewRequest | null>(null);

  const [focusTimer, setFocusTimer] = useState<FocusTimerState>({
    mode: "pomodoro",
    phase: "work",
    running: false,
    remainingMs: DEFAULT_SETTINGS.focus.workMinutes * 60_000,
    elapsedMs: 0,
    completedSessions: 0,
    laps: [],
  });

  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const liveHudTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mediaPeekTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const welcomePeekTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const welcomePeekTriggeredRef = useRef(false);
  const peekHoveredRef = useRef(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const hideStateRef = useRef(hideState);
  hideStateRef.current = hideState;
  const focusTimerRef = useRef(focusTimer);
  focusTimerRef.current = focusTimer;
  const liveHudRef = useRef(liveHud);
  liveHudRef.current = liveHud;
  const mediaHydratedRef = useRef(false);
  const lastMediaTrackKeyRef = useRef<string | null>(null);
  const privacyHydratedRef = useRef(false);
  const prevPrivacyRef = useRef<{ mic: boolean; cam: boolean }>({ mic: false, cam: false });
  const shellRef = useRef<HTMLDivElement | null>(null);

  const scheduleBannerDismiss = useCallback((dwellMs: number) => {
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = null;
    if (peekHoveredRef.current) return;
    bannerTimerRef.current = setTimeout(() => setBanner(null), dwellMs);
  }, []);

  const scheduleLiveHudDismiss = useCallback((dwellMs: number) => {
    if (liveHudTimerRef.current) clearTimeout(liveHudTimerRef.current);
    liveHudTimerRef.current = null;
    if (peekHoveredRef.current) return;
    liveHudTimerRef.current = setTimeout(() => setLiveHud(null), dwellMs);
  }, []);

  const scheduleMediaPeekDismiss = useCallback((dwellMs: number) => {
    if (mediaPeekTimerRef.current) clearTimeout(mediaPeekTimerRef.current);
    mediaPeekTimerRef.current = null;
    if (peekHoveredRef.current) return;
    mediaPeekTimerRef.current = setTimeout(() => setMediaPeekActive(false), dwellMs);
  }, []);

  const clearWelcomePeek = useCallback(() => {
    if (welcomePeekTimerRef.current) {
      clearTimeout(welcomePeekTimerRef.current);
      welcomePeekTimerRef.current = null;
    }
    setWelcomePeekMessage(null);
  }, []);

  const pushLiveHud = useCallback(
    (hud: LiveHudEvent, dwellMs = 2200) => {
      const current = liveHudRef.current;
      if (
        current &&
        classifyLiveHudPriority(current) === "critical" &&
        classifyLiveHudPriority(hud) === "passive"
      ) {
        return;
      }
      setLiveHud(hud);
      scheduleLiveHudDismiss(dwellMs);
    },
    [scheduleLiveHudDismiss]
  );

  // Hydrate initial state independently (one failure never drops other widgets)
  useEffect(() => {
    let active = true;
    Promise.allSettled([
      adapter.getSettings(),
      adapter.getMediaState(),
      adapter.getAudioState(),
      adapter.listNotes(),
      adapter.listNotifications(),
      adapter.listClipboard(),
      adapter.listPinnedFiles(),
      adapter.getCodingAgentsState(),
      adapter.getPrivacyDots(),
      adapter.getQuickControlsState(),
      adapter.getWeatherState(false),
    ]).then(([s, m, a, n, notif, clip, f, ag, priv, ctrl, w]) => {
      if (!active) return;
      if (s.status === "fulfilled") {
        setSettings(s.value);
        setFocusTimer((prev) => ({
          ...prev,
          remainingMs: s.value.focus.workMinutes * 60_000,
        }));
        if (
          !welcomePeekTriggeredRef.current &&
          shouldTriggerFirstLaunchPeek(adapter.mode, s.value.hasCompletedFirstLaunch)
        ) {
          welcomePeekTriggeredRef.current = true;
          const message = formatFirstLaunchWelcomeMessage(s.value.globalHotkey);
          setWelcomePeekMessage(message);
          if (welcomePeekTimerRef.current) clearTimeout(welcomePeekTimerRef.current);
          welcomePeekTimerRef.current = setTimeout(() => {
            welcomePeekTimerRef.current = null;
            setWelcomePeekMessage(null);
          }, 5500);
          adapter.updateSettings({ hasCompletedFirstLaunch: true }).catch(() => {});
        }
      }
      if (m.status === "fulfilled") {
        setMedia(m.value);
        lastMediaTrackKeyRef.current =
          m.value.hasSession && m.value.title
            ? `${m.value.title}::${m.value.artist}`
            : null;
        mediaHydratedRef.current = true;
      }
      if (a.status === "fulfilled") setAudio(a.value);
      if (n.status === "fulfilled") setNotes(n.value);
      if (notif.status === "fulfilled") setNotifications(notif.value);
      if (clip.status === "fulfilled") setClipboard(clip.value);
      if (f.status === "fulfilled") setFiles(f.value);
      if (ag.status === "fulfilled") setAgents(ag.value);
      if (priv.status === "fulfilled") {
        setPrivacy(priv.value);
        prevPrivacyRef.current = {
          mic: priv.value.micActive,
          cam: priv.value.camActive,
        };
        privacyHydratedRef.current = true;
      }
      if (ctrl.status === "fulfilled") setControls(ctrl.value);
      if (w.status === "fulfilled") setWeather(w.value);
    });

    const unsub = adapter.subscribe((evt) => {
      if (evt.type === "settings") setSettings(evt.payload);
      if (evt.type === "media") {
        setMedia(evt.payload);
        const nextKey =
          evt.payload.hasSession && evt.payload.title
            ? `${evt.payload.title}::${evt.payload.artist}`
            : null;
        if (
          mediaHydratedRef.current &&
          evt.payload.isPlaying &&
          nextKey !== null &&
          nextKey !== lastMediaTrackKeyRef.current &&
          !hideStateRef.current.focusAssistQuiet
        ) {
          setMediaPeekActive(true);
          scheduleMediaPeekDismiss(2600);
        }
        lastMediaTrackKeyRef.current = nextKey;
        if (!mediaHydratedRef.current) {
          mediaHydratedRef.current = true;
        }
      }
      if (evt.type === "audio") {
        setAudio(evt.payload);
        setControls((prev) =>
          prev.micMuted === evt.payload.inputMuted
            ? prev
            : { ...prev, micMuted: evt.payload.inputMuted }
        );
      }
      if (evt.type === "notes") setNotes(evt.payload);
      if (evt.type === "notifications") setNotifications(evt.payload);
      if (evt.type === "clipboard") setClipboard(evt.payload);
      if (evt.type === "files") setFiles(evt.payload);
      if (evt.type === "agents") setAgents(evt.payload);
      if (evt.type === "privacy") {
        setPrivacy(evt.payload);
        if (
          privacyHydratedRef.current &&
          settingsRef.current.showPrivacyDots &&
          !hideStateRef.current.focusAssistQuiet
        ) {
          const prev = prevPrivacyRef.current;
          const camStarted = !prev.cam && evt.payload.camActive;
          const micStarted = !prev.mic && evt.payload.micActive;
          if (camStarted || micStarted) {
            const camApp = evt.payload.camApps[0] ?? "Camera";
            const micApp = evt.payload.micApps[0] ?? "Microphone";
            const sharedApp =
              evt.payload.camApps.find((c) =>
                evt.payload.micApps.some((m) => m.toLowerCase() === c.toLowerCase())
              ) ?? null;

            if ((camStarted && micStarted) || (sharedApp && evt.payload.camActive && evt.payload.micActive)) {
              pushLiveHud(
                {
                  kind: "privacy",
                  device: "both",
                  appName: sharedApp ?? camApp,
                  timestamp: Date.now(),
                },
                3000
              );
            } else if (camStarted) {
              pushLiveHud(
                {
                  kind: "privacy",
                  device: "cam",
                  appName: camApp,
                  timestamp: Date.now(),
                },
                2800
              );
            } else if (micStarted) {
              pushLiveHud(
                {
                  kind: "privacy",
                  device: "mic",
                  appName: micApp,
                  timestamp: Date.now(),
                },
                2800
              );
            }
          }
        }
        prevPrivacyRef.current = {
          mic: evt.payload.micActive,
          cam: evt.payload.camActive,
        };
        if (!privacyHydratedRef.current) {
          privacyHydratedRef.current = true;
        }
      }
      if (evt.type === "quick-controls") setControls(evt.payload);
      if (evt.type === "weather") setWeather(evt.payload);
      if (evt.type === "vitals") setVitals(evt.payload);
      if (evt.type === "file-drag") setOsFileDrag(evt.payload);
      if (evt.type === "notification-banner") {
        const incoming = evt.payload;
        setBanner(incoming);
        const totalChars = (incoming.title?.length ?? 0) + (incoming.body?.length ?? 0);
        const dwellMs = totalChars > 115 ? 6400 : totalChars > 54 ? 5400 : 4400;
        scheduleBannerDismiss(dwellMs);
      }
      if (evt.type === "volume-hud") {
        pushLiveHud(
          {
            kind: "volume",
            volume: evt.payload.volume,
            muted: evt.payload.muted,
            timestamp: evt.payload.timestamp,
          },
          1800
        );
      }
      if (evt.type === "live-hud") {
        const dwell =
          evt.payload.kind === "brightness"
            ? 1800
            : evt.payload.kind === "lock-key"
              ? 2000
              : evt.payload.kind === "power" && evt.payload.lowBattery
                ? 3600
                : evt.payload.kind === "focus-complete"
                  ? 4200
                  : 2300;
        pushLiveHud(evt.payload, dwell);
      }
    });

    return () => {
      active = false;
      unsub();
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
      if (liveHudTimerRef.current) clearTimeout(liveHudTimerRef.current);
      if (mediaPeekTimerRef.current) clearTimeout(mediaPeekTimerRef.current);
      if (welcomePeekTimerRef.current) clearTimeout(welcomePeekTimerRef.current);
    };
  }, [adapter, pushLiveHud, scheduleBannerDismiss, scheduleMediaPeekDismiss]);

  useEffect(() => {
    if (expanded && welcomePeekMessage) {
      clearWelcomePeek();
    }
  }, [expanded, welcomePeekMessage, clearWelcomePeek]);

  // Subtle demo music audio sync for simulator
  useEffect(() => {
    if (!enableDemoAudio) return;
    if (media.isPlaying) {
      islandAudio.startDemoMusic(0.045);
      islandAudio.setDemoMusicVolume(media.appVolume, media.appMuted);
    } else {
      islandAudio.stopDemoMusic();
    }
    return () => {
      islandAudio.stopDemoMusic();
    };
  }, [enableDemoAudio, media.isPlaying, media.appVolume, media.appMuted]);

  // Focus timer high-precision loop
  useEffect(() => {
    if (!focusTimer.running) return;
    let last = performance.now();
    const interval = setInterval(() => {
      const now = performance.now();
      const delta = now - last;
      last = now;
      const prev = focusTimerRef.current;
      if (!prev.running) return;

      if (prev.mode === "stopwatch") {
        setFocusTimer((cur) =>
          cur.running ? { ...cur, elapsedMs: cur.elapsedMs + delta } : cur
        );
        return;
      }

      const nextRemaining = prev.remainingMs - delta;
      if (nextRemaining <= 0) {
        if (settings.focus.chimeEnabled) {
          islandAudio.playChime();
        }
        if (prev.mode === "zen") {
          islandAudio.stopZenNoise();
          adapter.setZenOverlay(false).catch(() => {});
        }

        let label = "Timer finished";
        let detail = `${settings.focus.timerMinutes}m`;
        let nextState: FocusTimerState;

        if (prev.mode === "pomodoro") {
          if (prev.phase === "work") {
            const nextCompleted = prev.completedSessions + 1;
            const isLongBreak =
              nextCompleted % Math.max(1, settings.focus.workSessions) === 0;
            const nextPhase = isLongBreak ? "long-break" : "short-break";
            const breakMins = isLongBreak
              ? settings.focus.longBreakMinutes
              : settings.focus.shortBreakMinutes;
            label = "Focus complete";
            detail = isLongBreak ? `Long break · ${breakMins}m` : `Break · ${breakMins}m`;
            nextState = {
              ...prev,
              running: false,
              phase: nextPhase,
              remainingMs: breakMins * 60_000,
              completedSessions: nextCompleted,
            };
          } else {
            label = "Break over";
            detail = `Focus · ${settings.focus.workMinutes}m`;
            nextState = {
              ...prev,
              running: false,
              phase: "work",
              remainingMs: settings.focus.workMinutes * 60_000,
            };
          }
        } else {
          if (prev.mode === "zen") {
            label = "Zen complete";
            detail = `${settings.focus.zenMinutes}m`;
          }
          nextState = {
            ...prev,
            running: false,
            remainingMs: 0,
          };
        }

        focusTimerRef.current = nextState;
        setFocusTimer(nextState);
        pushLiveHud(
          {
            kind: "focus-complete",
            label,
            detail,
            timestamp: Date.now(),
          },
          4200
        );
        return;
      }

      setFocusTimer((cur) =>
        cur.running ? { ...cur, remainingMs: Math.max(0, cur.remainingMs - delta) } : cur
      );
    }, focusTimer.mode === "stopwatch" ? 40 : 200);
    return () => clearInterval(interval);
  }, [
    focusTimer.running,
    focusTimer.mode,
    settings.focus.chimeEnabled,
    settings.focus.workMinutes,
    settings.focus.shortBreakMinutes,
    settings.focus.longBreakMinutes,
    settings.focus.workSessions,
    settings.focus.zenMinutes,
    settings.focus.timerMinutes,
    adapter,
    pushLiveHud,
  ]);

  const visibleWidgets = useMemo(() => {
    const enabled = new Set(settings.enabledWidgets);
    const ordered = settings.widgetOrder.filter((id) => enabled.has(id));
    return ordered.length > 0 ? ordered : (["clock"] as WidgetId[]);
  }, [settings.enabledWidgets, settings.widgetOrder]);

  const effectiveWidget = visibleWidgets.includes(activeWidget)
    ? activeWidget
    : visibleWidgets[0]!;

  const railLayoutId = useId();
  const prevWidgetRef = useRef<WidgetId>(effectiveWidget);
  const pendingTransitionRef = useRef<WidgetSlideCustom | null>(null);
  const widgetTransitionRef = useRef<WidgetSlideCustom>({
    direction: 1,
    input: "pointer",
  });
  const lastWheelSwitchRef = useRef<number>(0);

  if (prevWidgetRef.current !== effectiveWidget) {
    if (pendingTransitionRef.current) {
      widgetTransitionRef.current = pendingTransitionRef.current;
      pendingTransitionRef.current = null;
    } else {
      const prevIdx = visibleWidgets.indexOf(prevWidgetRef.current);
      const nextIdx = visibleWidgets.indexOf(effectiveWidget);
      widgetTransitionRef.current = {
        direction: computeWidgetSlideDirection(prevIdx, nextIdx, visibleWidgets.length),
        input: "pointer",
      };
    }
    prevWidgetRef.current = effectiveWidget;
  }
  const widgetTransition = widgetTransitionRef.current;

  const switchWidgetWithMotion = useCallback(
    (next: WidgetId, input: "pointer" | "keyboard", explicitDir?: -1 | 1) => {
      if (next === effectiveWidget) return;
      const prevIdx = visibleWidgets.indexOf(effectiveWidget);
      const nextIdx = visibleWidgets.indexOf(next);
      pendingTransitionRef.current = {
        direction: computeWidgetSlideDirection(
          prevIdx,
          nextIdx,
          visibleWidgets.length,
          explicitDir
        ),
        input,
      };
      onActiveWidgetChange(next);
    },
    [effectiveWidget, visibleWidgets, onActiveWidgetChange]
  );

  // On-demand 2s System Vitals polling strictly while Vitals widget is visible
  useEffect(() => {
    const active = expanded && effectiveWidget === "vitals";
    adapter.setVitalsPolling?.(active).catch(() => {});
    if (active) {
      adapter
        .getSystemVitals()
        .then(setVitals)
        .catch(() => {});
    }
    return () => {
      if (active) {
        adapter.setVitalsPolling?.(false).catch(() => {});
      }
    };
  }, [adapter, expanded, effectiveWidget]);

  // Hydrate initial vitals once when user selects Battery or CPU/RAM for an idle slot
  const needsIdleVitals =
    settings.idlePill.enabled &&
    (settings.idlePill.leftSlot === "battery" ||
      settings.idlePill.rightSlot === "battery" ||
      settings.idlePill.leftSlot === "vitals" ||
      settings.idlePill.rightSlot === "vitals");

  useEffect(() => {
    if (!needsIdleVitals) return;
    adapter
      .getSystemVitals()
      .then(setVitals)
      .catch(() => {});
  }, [adapter, needsIdleVitals]);

  // Refresh Quick Controls snapshot when switching to Controls widget
  useEffect(() => {
    if (expanded && effectiveWidget === "controls") {
      adapter
        .getQuickControlsState()
        .then(setControls)
        .catch(() => {});
    }
  }, [adapter, expanded, effectiveWidget]);

  // Keyboard Left/Right (and Up/Down) widget cycling when expanded and not typing in an input
  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        const idx = visibleWidgets.indexOf(effectiveWidget);
        if (idx >= 0) {
          switchWidgetWithMotion(
            visibleWidgets[(idx + 1) % visibleWidgets.length]!,
            "keyboard",
            1
          );
        }
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        const idx = visibleWidgets.indexOf(effectiveWidget);
        if (idx >= 0) {
          switchWidgetWithMotion(
            visibleWidgets[(idx - 1 + visibleWidgets.length) % visibleWidgets.length]!,
            "keyboard",
            -1
          );
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [expanded, visibleWidgets, effectiveWidget, switchWidgetWithMotion]);

  // Compute liquid dimensions based on state (closed, dynamic banner peek, eyedropper, live HUD, live media pill, expanded)
  const bannerLayout = useMemo(() => {
    if (!banner) return null;
    const totalChars = (banner.title?.length ?? 0) + (banner.body?.length ?? 0);
    if (totalChars > 115) {
      return { width: 468, height: 88, lines: 3 as const };
    }
    if (totalChars > 54) {
      return { width: 404, height: 68, lines: 2 as const };
    }
    return { width: 328, height: 54, lines: 1 as const };
  }, [banner]);

  const unreadInboxCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const idlePillResolution = useMemo(
    () =>
      resolveIdlePillSlots({
        idlePill: settings.idlePill,
        weather,
        weatherShowInClosedPill: settings.weather.showInClosedPill,
        vitals,
        pinnedFilesCount: files.length,
        unreadInboxCount,
      }),
    [
      settings.idlePill,
      weather,
      settings.weather.showInClosedPill,
      vitals,
      files.length,
      unreadInboxCount,
    ]
  );

  const hasLeftIdleIndicators =
    controls.keepAwakeActive ||
    (settings.showPrivacyDots && (privacy.micActive || privacy.camActive));
  const hasRightIdleIndicators = Boolean(agents.activePrompt);

  const liveHudDims = useMemo(() => computeLiveHudDims(liveHud), [liveHud]);

  const welcomePeekDims = useMemo(() => {
    if (!welcomePeekMessage) return null;
    const raw = 56 + welcomePeekMessage.length * 6.4;
    const snapped = Math.max(264, Math.min(396, Math.ceil(raw / 4) * 4));
    return { width: snapped, height: 34 };
  }, [welcomePeekMessage]);

  const effectiveDragOver = isDragOver || osFileDrag.active;
  const dragPromptTitle =
    osFileDrag.active && osFileDrag.count > 1
      ? `Drop ${osFileDrag.count} files to hold`
      : "Drop to hold in NaphIsle";

  const targetBounds = useMemo(() => {
    const hasActivity =
      media.isPlaying ||
      focusTimer.running ||
      hasLeftIdleIndicators ||
      hasRightIdleIndicators ||
      idlePillResolution.layout !== "empty";

    const idleDims =
      !media.isPlaying && !focusTimer.running
        ? computeIdlePillBounds({
            shape: settings.shape,
            resolution: idlePillResolution,
            hasLeftIndicators: hasLeftIdleIndicators,
            hasRightIndicators: hasRightIdleIndicators,
          })
        : null;

    return computeIslandTargetBounds({
      expanded,
      size: settings.size,
      shape: settings.shape,
      bannerDims: bannerLayout
        ? { width: bannerLayout.width, height: bannerLayout.height }
        : null,
      isEyedropperActive: controls.eyedropperActive,
      liveHudDims,
      welcomePeekDims,
      isDragOver: effectiveDragOver,
      mediaIsPlaying: media.isPlaying,
      mediaTitle: media.title,
      mediaArtist: media.artist,
      hasActivity,
      idleDims,
    });
  }, [
    expanded,
    settings.size,
    settings.shape,
    bannerLayout,
    controls.eyedropperActive,
    hasLeftIdleIndicators,
    hasRightIdleIndicators,
    idlePillResolution,
    liveHudDims,
    welcomePeekDims,
    effectiveDragOver,
    media.isPlaying,
    media.title,
    media.artist,
    focusTimer.running,
  ]);

  // Sync window hit-area bounds with Tauri backend
  useEffect(() => {
    adapter.setIslandExpanded(expanded, targetBounds).catch(() => {});
  }, [adapter, expanded, targetBounds]);

  // Evaluate whether a live transient event should temporarily peek a hidden island
  const eventPeeking = useMemo(
    () =>
      evaluateActiveEventPeek({
        expanded,
        hideState,
        settings,
        bannerActive: Boolean(banner),
        eyedropperActive: controls.eyedropperActive,
        liveHud,
        mediaPeekActive,
        welcomePeekActive: Boolean(welcomePeekMessage),
      }),
    [
      expanded,
      hideState,
      settings,
      banner,
      controls.eyedropperActive,
      liveHud,
      mediaPeekActive,
      welcomePeekMessage,
    ]
  );

  useEffect(() => {
    onEventPeekChange?.(eventPeeking);
    adapter.setEventPeekActive?.(eventPeeking).catch(() => {});
  }, [adapter, eventPeeking, onEventPeekChange]);

  useEffect(() => {
    return () => {
      adapter.setEventPeekActive?.(false).catch(() => {});
    };
  }, [adapter]);

  const handleWheelCycle = useCallback(
    (e: React.WheelEvent) => {
      if (!expanded || Math.abs(e.deltaY) < 18) return;
      const now = performance.now();
      if (now - lastWheelSwitchRef.current < 120) return;
      lastWheelSwitchRef.current = now;
      const idx = visibleWidgets.indexOf(effectiveWidget);
      if (idx < 0) return;
      const dir: -1 | 1 = e.deltaY > 0 ? 1 : -1;
      const nextIdx =
        dir === 1
          ? (idx + 1) % visibleWidgets.length
          : (idx - 1 + visibleWidgets.length) % visibleWidgets.length;
      switchWidgetWithMotion(visibleWidgets[nextIdx]!, "pointer", dir);
    },
    [expanded, visibleWidgets, effectiveWidget, switchWidgetWithMotion]
  );

  const handleDropFiles = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
      // On Tauri desktop, native `tauri://drag-drop` delivers real absolute OS paths
      if (adapter.mode === "desktop") return;
      const dropped = Array.from(e.dataTransfer.files);
      if (dropped.length === 0) return;
      const paths = dropped.map(
        (f) => (f as File & { path?: string }).path || f.name
      );
      adapter.addPinnedFiles(paths).catch(() => {});
      onActiveWidgetChange("files");
      onExpandedChange(true);
    },
    [adapter, onActiveWidgetChange, onExpandedChange]
  );

  const cornerRadii = useMemo(() => {
    if (settings.shape === "floating") {
      const r = expanded ? 28 : Math.round(targetBounds.height / 2);
      return {
        borderTopLeftRadius: r,
        borderTopRightRadius: r,
        borderBottomRightRadius: r,
        borderBottomLeftRadius: r,
      };
    }
    const r = expanded ? 28 : 16;
    if (settings.edge === "bottom") {
      return {
        borderTopLeftRadius: r,
        borderTopRightRadius: r,
        borderBottomRightRadius: 0,
        borderBottomLeftRadius: 0,
      };
    }
    if (settings.edge === "left") {
      return {
        borderTopLeftRadius: 0,
        borderTopRightRadius: r,
        borderBottomRightRadius: r,
        borderBottomLeftRadius: 0,
      };
    }
    if (settings.edge === "right") {
      return {
        borderTopLeftRadius: r,
        borderTopRightRadius: 0,
        borderBottomRightRadius: 0,
        borderBottomLeftRadius: r,
      };
    }
    return {
      borderTopLeftRadius: 0,
      borderTopRightRadius: 0,
      borderBottomRightRadius: r,
      borderBottomLeftRadius: r,
    };
  }, [settings.shape, settings.edge, expanded, targetBounds.height]);

  const openSettings = useCallback(() => {
    if (onOpenSettings) {
      onOpenSettings();
    } else {
      adapter.openSettingsWindow().catch(() => {});
    }
  }, [adapter, onOpenSettings]);

  // Stable memoized callbacks so React.memo & NotesWidget autosave don't thrash on ticks
  const handleMediaControl = useCallback(
    (action: "play" | "pause" | "toggle" | "next" | "prev" | "shuffle" | "repeat") =>
      adapter.mediaControl(action),
    [adapter]
  );
  const handleMediaSeek = useCallback(
    (sec: number) => adapter.mediaSeek(sec),
    [adapter]
  );
  const handleMediaAppVolume = useCallback(
    (v: number, m?: boolean) => adapter.setMediaAppVolume(v, m),
    [adapter]
  );
  const handleFocusMediaApp = useCallback(
    () => adapter.focusMediaApp(),
    [adapter]
  );
  const handleSelectMediaSession = useCallback(
    (sessionId: string) => {
      adapter.selectMediaSession?.(sessionId).catch(() => {});
    },
    [adapter]
  );
  const handleLyricsOffset = useCallback(
    (offsetMs: number) => adapter.setLyricsOffset?.(offsetMs),
    [adapter]
  );
  const handleRetryLyrics = useCallback(
    () => adapter.retryLyrics?.(),
    [adapter]
  );
  const handleUpsertNote = useCallback(
    (note: Parameters<IslandBackendAdapter["upsertNote"]>[0]) => adapter.upsertNote(note),
    [adapter]
  );
  const handleDeleteNote = useCallback(
    (id: string) => adapter.deleteNote(id),
    [adapter]
  );
  const handleMasterVol = useCallback(
    (v: number, m?: boolean) => adapter.setMasterVolume(v, m),
    [adapter]
  );
  const handleInputVol = useCallback(
    (v: number, m?: boolean) => adapter.setInputVolume(v, m),
    [adapter]
  );
  const handleAppVol = useCallback(
    (id: string, v: number, m?: boolean) => adapter.setAppVolume(id, v, m),
    [adapter]
  );
  const handleDeviceChange = useCallback(
    (id: string) => adapter.setOutputDevice(id),
    [adapter]
  );
  const handleRespondAgent = useCallback(
    (promptId: string, ans: Parameters<IslandBackendAdapter["respondToAgentPrompt"]>[1]) =>
      adapter.respondToAgentPrompt(promptId, ans),
    [adapter]
  );
  const handleFocusAgent = useCallback(
    (sid: string) => adapter.focusAgentWindow(sid),
    [adapter]
  );
  const handlePickFiles = useCallback(() => {
    if (adapter.pickFiles) {
      adapter.pickFiles().catch(() => {});
    } else {
      adapter
        .addPinnedFiles([`C:\\Users\\Demo\\Desktop\\spec-${files.length + 1}.pdf`])
        .catch(() => {});
    }
  }, [adapter, files.length]);

  const handleOpenPreview = useCallback(
    (req: PreviewRequest) => {
      if (adapter.openPreviewWindow) {
        adapter.openPreviewWindow(req).catch(() => {});
      } else {
        setModalPreview(req);
      }
    },
    [adapter]
  );

  const handleInspectClipboardImage = useCallback(
    (item: ClipboardItem) => {
      handleOpenPreview({
        kind: "clipboard-image",
        itemId: item.id,
        title: item.fileName ?? item.text ?? "Screenshot",
        imageUrl: item.previewUrl,
      });
    },
    [handleOpenPreview]
  );

  const handleEditClipboardText = useCallback(
    (item: ClipboardItem) => {
      handleOpenPreview({
        kind: "clipboard-text",
        itemId: item.id,
        text: item.text,
      });
    },
    [handleOpenPreview]
  );

  const handleExpandNote = useCallback(
    (noteId: string) => {
      handleOpenPreview({ kind: "note", noteId });
    },
    [handleOpenPreview]
  );

  const handleInspectFileImage = useCallback(
    (file: PinnedFile) => {
      handleOpenPreview({
        kind: "file-image",
        fileId: file.id,
        title: file.name,
        path: file.path,
        imageUrl: file.thumbnailUrl,
      });
    },
    [handleOpenPreview]
  );

  const handleSetKeepAwake = useCallback(
    (active: boolean, durationMinutes?: number | null) => {
      adapter
        .setKeepAwake(active, durationMinutes)
        .then(setControls)
        .catch(() => {});
    },
    [adapter]
  );

  const handleSetBrightness = useCallback(
    (level: number) => {
      adapter
        .setBrightness(level)
        .then(setControls)
        .catch(() => {});
    },
    [adapter]
  );

  const handleSetRadio = useCallback(
    (kind: "wifi" | "bluetooth", enabled: boolean) => {
      adapter
        .setRadioEnabled(kind, enabled)
        .then(setControls)
        .catch(() => {});
    },
    [adapter]
  );

  const handleToggleMicMute = useCallback(() => {
    adapter.setInputVolume(audio.inputVolume, !audio.inputMuted).catch(() => {});
  }, [adapter, audio.inputVolume, audio.inputMuted]);

  const handleSystemAction = useCallback(
    (action: "lock" | "sleep" | "snip") => {
      if (action === "snip") {
        onExpandedChange(false);
      }
      adapter.runSystemAction(action).catch(() => {});
    },
    [adapter, onExpandedChange]
  );

  const handleStartEyedropper = useCallback(() => {
    onExpandedChange(false);
    adapter.startColorEyedropper().catch(() => {});
  }, [adapter, onExpandedChange]);

  const handleToggleWeatherUnit = useCallback(
    (unit: "c" | "f") => {
      adapter
        .updateSettings({ weather: { ...settings.weather, unit } })
        .catch(() => {});
    },
    [adapter, settings.weather]
  );

  const handleRefreshWeather = useCallback(() => {
    adapter
      .getWeatherState(true)
      .then(setWeather)
      .catch(() => {});
  }, [adapter]);

  const handleSearchWeatherCities = useCallback(
    (q: string) => adapter.searchWeatherCities(q),
    [adapter]
  );

  const handleDetectWeatherCity = useCallback(
    () => adapter.detectWeatherCity(),
    [adapter]
  );

  const handleSelectWeatherCity = useCallback(
    async (city: WeatherCityResult) => {
      const next = await adapter.setWeatherLocation(city);
      setWeather(next);
    },
    [adapter]
  );

  const handleTerminateProcess = useCallback(
    (pid: number) => {
      adapter.terminateProcess(pid).catch(() => {});
    },
    [adapter]
  );

  const isNotch = settings.shape === "notch";
  const notchAlign =
    settings.edge === "bottom" ? "items-end" : "items-start";

  return (
    <div
      ref={shellRef}
      data-hidden={isHidden ? "true" : "false"}
      className={`ni-island-root relative flex max-w-full ${notchAlign} justify-center ${className}`}
      style={
        {
          "--island-bg": settings.backgroundColor,
          "--island-fg": settings.foregroundColor,
        } as React.CSSProperties
      }
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDropFiles}
    >
      {isNotch && (
        <NotchEar side="start" color={settings.backgroundColor} edge={settings.edge} />
      )}

      <motion.div
        data-expanded={expanded ? "true" : "false"}
        data-shape={settings.shape}
        className="ni-island-body"
        initial={false}
        animate={{
          width: targetBounds.width,
          height: targetBounds.height,
          ...cornerRadii,
        }}
        transition={LIQUID_ISLAND_SPRING}
        onMouseEnter={() => {
          if (!expanded && welcomePeekMessage) {
            clearWelcomePeek();
          }
          if (!expanded && (banner || liveHud || mediaPeekActive)) {
            peekHoveredRef.current = true;
            if (bannerTimerRef.current) {
              clearTimeout(bannerTimerRef.current);
              bannerTimerRef.current = null;
            }
            if (liveHudTimerRef.current) {
              clearTimeout(liveHudTimerRef.current);
              liveHudTimerRef.current = null;
            }
            if (mediaPeekTimerRef.current) {
              clearTimeout(mediaPeekTimerRef.current);
              mediaPeekTimerRef.current = null;
            }
          }
        }}
        onMouseLeave={() => {
          if (!peekHoveredRef.current) return;
          peekHoveredRef.current = false;
          if (banner) scheduleBannerDismiss(1200);
          if (liveHud) scheduleLiveHudDismiss(650);
          if (mediaPeekActive) scheduleMediaPeekDismiss(650);
        }}
        onClick={() => {
          if (!expanded) {
            const nextWidget = resolvePeekClickWidget({
              bannerActive: Boolean(banner),
              eyedropperActive: controls.eyedropperActive,
              liveHud,
              mediaPeekActive,
              visibleWidgets,
              fallbackWidget: effectiveWidget,
            });
            peekHoveredRef.current = false;
            if (bannerTimerRef.current) {
              clearTimeout(bannerTimerRef.current);
              bannerTimerRef.current = null;
            }
            if (liveHudTimerRef.current) {
              clearTimeout(liveHudTimerRef.current);
              liveHudTimerRef.current = null;
            }
            if (mediaPeekTimerRef.current) {
              clearTimeout(mediaPeekTimerRef.current);
              mediaPeekTimerRef.current = null;
            }
            if (banner) setBanner(null);
            if (liveHud) setLiveHud(null);
            if (mediaPeekActive) setMediaPeekActive(false);
            if (welcomePeekMessage) clearWelcomePeek();
            if (nextWidget !== activeWidget) {
              onActiveWidgetChange(nextWidget);
            }
            onExpandedChange(true);
          }
        }}
        onWheel={handleWheelCycle}
        style={{
          cursor: expanded ? "default" : "pointer",
        }}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {!expanded ? (
            <motion.div
              key={
                effectiveDragOver
                  ? "drag-over"
                  : banner
                    ? `banner-${banner.id}`
                    : controls.eyedropperActive
                      ? "eyedropper-live"
                      : liveHud
                        ? `live-hud-${liveHud.kind}`
                        : welcomePeekMessage
                          ? "welcome-peek"
                          : "closed-pill"
              }
              variants={BANNER_PEEK_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              transformTemplate={crispTransformTemplate}
              className="flex h-full w-full items-center justify-between px-3.5"
            >
              {effectiveDragOver ? (
                <div className="flex h-[42px] w-full flex-col items-center justify-center rounded-2xl border border-dashed border-[#6ea8fe]/65 bg-[#6ea8fe]/[0.08] px-3 text-center">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-white">
                    <span className="h-2 w-2 rounded-full bg-[#6ea8fe] shadow-[0_0_8px_rgba(110,168,254,0.9)]" />
                    <span>{dragPromptTitle}</span>
                  </div>
                  <span className="text-[9.5px] text-white/55">
                    Release to keep within reach
                  </span>
                </div>
              ) : banner ? (
                <div className="flex w-full items-center gap-2.5 overflow-hidden py-1.5 text-left">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.08]">
                    <AppIcon
                      appKey={banner.appKey}
                      appName={banner.appName}
                      iconDataUrl={banner.iconDataUrl}
                      size={20}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[12px] font-semibold text-white">
                        {banner.title}
                      </span>
                      <span className="shrink-0 text-[10px] text-white/45">
                        {banner.appName}
                      </span>
                    </div>
                    <p
                      className={`mt-0.5 text-[11px] leading-[1.34] text-white/75 ${
                        bannerLayout?.lines === 3
                          ? "line-clamp-3"
                          : bannerLayout?.lines === 2
                            ? "line-clamp-2"
                            : "truncate"
                      }`}
                    >
                      {banner.body}
                    </p>
                  </div>
                </div>
              ) : controls.eyedropperActive ? (
                <div className="flex w-full items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-4 w-4 rounded-full ring-1 ring-white/40"
                      style={{
                        backgroundColor: controls.eyedropperHex ?? "#ffffff",
                      }}
                    />
                    <span className="font-mono text-[11.5px] font-semibold text-white">
                      {controls.eyedropperHex ?? "Move cursor"}
                    </span>
                  </div>
                  <span className="text-[10px] text-white/50">Click · Esc</span>
                </div>
              ) : liveHud ? (
                liveHud.kind === "volume" ? (
                  <div className="flex w-full items-center gap-2.5">
                    {liveHud.muted || liveHud.volume === 0 ? (
                      <VolumeX className="h-3.5 w-3.5 shrink-0 text-white/60" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5 shrink-0 text-white/85" />
                    )}
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                      <motion.div
                        className="h-full rounded-full bg-white"
                        animate={{
                          width: `${liveHud.muted ? 0 : liveHud.volume}%`,
                        }}
                        transition={LIQUID_PILL_SPRING}
                      />
                    </div>
                    <span className="w-6 text-right text-[11px] font-medium text-white/80 tabular-nums">
                      {liveHud.muted ? "0" : liveHud.volume}
                    </span>
                  </div>
                ) : liveHud.kind === "brightness" ? (
                  <div className="flex w-full items-center gap-2.5">
                    <Sun className="h-3.5 w-3.5 shrink-0 text-[#ffd166]" />
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                      <motion.div
                        className="h-full rounded-full bg-[#ffd166]"
                        animate={{ width: `${liveHud.level}%` }}
                        transition={LIQUID_PILL_SPRING}
                      />
                    </div>
                    <span className="w-7 text-right text-[11px] font-medium text-white/85 tabular-nums">
                      {liveHud.level}%
                    </span>
                  </div>
                ) : liveHud.kind === "power" ? (
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {liveHud.charging ? (
                        <BatteryCharging className="h-4 w-4 shrink-0 text-[#5dd879]" />
                      ) : liveHud.lowBattery ? (
                        <BatteryLow className="h-4 w-4 shrink-0 text-[#ff6b6b]" />
                      ) : (
                        <BatteryFull className="h-4 w-4 shrink-0 text-white/80" />
                      )}
                      <span className="truncate text-[11.5px] font-semibold text-white">
                        {liveHud.label}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 text-[11.5px] font-bold tabular-nums ${
                        liveHud.charging
                          ? "text-[#5dd879]"
                          : liveHud.lowBattery
                            ? "text-[#ff6b6b]"
                            : "text-white/85"
                      }`}
                    >
                      {liveHud.percent}%
                    </span>
                  </div>
                ) : liveHud.kind === "bluetooth" ? (
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <Bluetooth
                        className={`h-3.5 w-3.5 shrink-0 ${
                          liveHud.connected ? "text-[#6ea8fe]" : "text-white/45"
                        }`}
                      />
                      <span className="truncate text-[11.5px] font-semibold text-white">
                        {liveHud.deviceName}
                      </span>
                    </div>
                    <span className="shrink-0 text-[10.5px] font-medium text-white/60 tabular-nums">
                      {liveHud.connected
                        ? liveHud.batteryPercent !== null
                          ? `${liveHud.batteryPercent}%`
                          : "Connected"
                        : "Disconnected"}
                    </span>
                  </div>
                ) : liveHud.kind === "lock-key" ? (
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Keyboard className="h-3.5 w-3.5 shrink-0 text-white/75" />
                      <span className="text-[11.5px] font-semibold text-white">
                        {liveHud.key === "caps" ? "Caps Lock" : "Num Lock"}
                      </span>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        liveHud.enabled
                          ? "bg-white text-[#0a0a0a]"
                          : "bg-white/12 text-white/60"
                      }`}
                    >
                      {liveHud.enabled ? "On" : "Off"}
                    </span>
                  </div>
                ) : liveHud.kind === "focus-complete" ? (
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <Alarm className="h-3.5 w-3.5 shrink-0 text-[#ffb340]" />
                      <span className="truncate text-[11.5px] font-semibold text-white">
                        {liveHud.label}
                      </span>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#ffb340]/18 px-2 py-0.5 text-[10px] font-semibold text-[#ffb340]">
                      {liveHud.detail}
                    </span>
                  </div>
                ) : liveHud.kind === "privacy" ? (
                  <div className="flex w-full items-center justify-center gap-2 overflow-hidden">
                    <div className="flex shrink-0 items-center gap-1">
                      {(liveHud.device === "cam" || liveHud.device === "both") && (
                        <span className="h-2.5 w-2.5 rounded-full bg-[#5dd879] shadow-[0_0_8px_rgba(93,216,121,0.85)]" />
                      )}
                      {(liveHud.device === "mic" || liveHud.device === "both") && (
                        <span className="h-2.5 w-2.5 rounded-full bg-[#ffb340] shadow-[0_0_8px_rgba(255,179,64,0.85)]" />
                      )}
                    </div>
                    <span className="truncate text-[11.5px] leading-none">
                      <span className="font-semibold text-white">
                        {liveHud.appName}
                      </span>{" "}
                      <span className="text-white/75">
                        {formatPrivacyHudVerb(liveHud.device)}
                      </span>
                    </span>
                  </div>
                ) : (
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-4 w-4 shrink-0 rounded-full ring-1 ring-white/40"
                        style={{ backgroundColor: liveHud.hex }}
                      />
                      <span className="font-mono text-[11.5px] font-semibold text-white">
                        {liveHud.hex}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#5dd879]">
                      <Pipette className="h-3 w-3" />
                      Copied
                    </span>
                  </div>
                )
              ) : welcomePeekMessage ? (
                <div className="flex w-full items-center justify-center gap-2 overflow-hidden">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-white/85" />
                  <span className="truncate text-[11.5px] font-medium leading-none text-white/90">
                    {welcomePeekMessage}
                  </span>
                </div>
              ) : media.isPlaying || focusTimer.running ? (
                <div className="flex w-full items-center justify-between gap-2.5">
                  {/* Left: Mic / Camera Privacy Dots + Keep-Awake Indicator + Album Art */}
                  <div className="flex shrink-0 items-center gap-1.5">
                    {settings.showPrivacyDots && privacy.micActive && (
                      <span
                        title={`Microphone: ${privacy.micApps.join(", ")}`}
                        className="h-2 w-2 rounded-full bg-[#ffb340] shadow-[0_0_8px_rgba(255,179,64,0.8)]"
                      />
                    )}
                    {settings.showPrivacyDots && privacy.camActive && (
                      <span
                        title={`Camera: ${privacy.camApps.join(", ")}`}
                        className="h-2 w-2 rounded-full bg-[#5dd879] shadow-[0_0_8px_rgba(93,216,121,0.8)]"
                      />
                    )}
                    {controls.keepAwakeActive && (
                      <span
                        title="Keep Awake active"
                        className="flex items-center text-[#ffb340]"
                      >
                        <Coffee className="h-3 w-3" />
                      </span>
                    )}
                    {media.isPlaying && (
                      <div className="relative flex h-5 w-5 shrink-0 items-center justify-center">
                        {media.artworkUrl ? (
                          <>
                            <span className="h-5 w-5 overflow-hidden rounded-[6px] ring-1 ring-white/15">
                              <img
                                src={media.artworkUrl}
                                alt=""
                                className="h-full w-full object-cover"
                              />
                            </span>
                            <span className="absolute -right-1 -bottom-0.5 flex h-3 w-3 items-center justify-center rounded-full bg-[#0a0a0a] ring-1 ring-[#0a0a0a]">
                              <MediaServiceLogo
                                sourceKey={media.sourceKey ?? media.sourceApp}
                                sourceLabel={media.sourceLabel ?? media.sourceApp}
                                sourceIconUrl={media.sourceIconUrl}
                                size={10}
                              />
                            </span>
                          </>
                        ) : (
                          <MediaServiceLogo
                            sourceKey={media.sourceKey ?? media.sourceApp}
                            sourceLabel={media.sourceLabel ?? media.sourceApp}
                            sourceIconUrl={media.sourceIconUrl}
                            size={18}
                          />
                        )}
                      </div>
                    )}
                  </div>

                  {/* Center: Focus Timer or Live Playing Track Title · Artist */}
                  <div className="flex min-w-0 flex-1 items-center justify-center overflow-hidden">
                    {focusTimer.running ? (
                      <span className="text-[11px] font-medium text-[#ffb340] tabular-nums">
                        {focusTimer.mode === "stopwatch"
                          ? formatDuration(focusTimer.elapsedMs / 1000)
                          : formatDuration(Math.ceil(focusTimer.remainingMs / 1000))}
                      </span>
                    ) : media.isPlaying && media.title ? (
                      (() => {
                        const needsMarquee =
                          media.title.length + (media.artist?.length ?? 0) > 26;
                        const trackContent = (
                          <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
                            <span className="text-[11.5px] font-semibold tracking-[-0.01em] text-white/95">
                              {media.title}
                            </span>
                            {media.artist && (
                              <span className="text-[10.5px] text-white/48">
                                {media.artist}
                              </span>
                            )}
                          </span>
                        );
                        return needsMarquee ? (
                          <div className="ni-marquee-mask w-full overflow-hidden">
                            <div className="ni-marquee-track">
                              <span className="pr-8">{trackContent}</span>
                              <span className="pr-8" aria-hidden="true">
                                {trackContent}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="truncate">{trackContent}</div>
                        );
                      })()
                    ) : null}
                  </div>

                  {/* Right: Agent Alert Dot or Live Equalizer */}
                  <div className="flex shrink-0 items-center gap-1.5">
                    {agents.activePrompt && (
                      <span
                        title={agents.activePrompt.title}
                        className="h-2 w-2 rounded-full bg-[#ffb340]"
                      />
                    )}
                    {media.isPlaying && (
                      <div className="flex h-3 items-end gap-[2px]">
                        {[0, 0.16, 0.32, 0.1].map((delay, idx) => (
                          <span
                            key={idx}
                            className="ni-eq-bar w-[2px] rounded-full bg-white/85"
                            style={{
                              height: "100%",
                              animationDelay: `${delay}s`,
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (() => {
                const renderIdleSlot = (slot: ResolvedIdleSlot | null) => {
                  if (!slot) return null;
                  const onSlotClick = (e: React.MouseEvent) => {
                    e.stopPropagation();
                    const nextWidget = resolveIdleSlotClickWidget(
                      slot.kind,
                      visibleWidgets,
                      effectiveWidget
                    );
                    if (nextWidget !== activeWidget) {
                      onActiveWidgetChange(nextWidget);
                    }
                    onExpandedChange(true);
                  };

                  let content: React.ReactNode = null;
                  if (slot.kind === "clock") {
                    content = (
                      <span className="text-[11px] font-medium tracking-[-0.01em] text-white/85">
                        <ClosedPillClock timeFormat={settings.idlePill.timeFormat} />
                      </span>
                    );
                  } else if (slot.kind === "date") {
                    content = (
                      <span className="text-[10.5px] font-medium text-white/65">
                        <ClosedPillDate />
                      </span>
                    );
                  } else if (slot.kind === "weather") {
                    content = (
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-white/80 tabular-nums">
                        <WeatherConditionIcon
                          code={weather.weatherCode}
                          isDay={weather.isDay}
                          className="h-3 w-3"
                        />
                        {formatWeatherTemp(weather.tempC, settings.weather.unit)}
                      </span>
                    );
                  } else if (slot.kind === "battery" && vitals.batteryPercent !== null) {
                    const pct = vitals.batteryPercent;
                    content = (
                      <span
                        className={`inline-flex items-center gap-1 text-[10.5px] font-medium tabular-nums ${
                          vitals.batteryCharging
                            ? "text-[#5dd879]"
                            : pct <= 20
                              ? "text-[#ff6b6b]"
                              : "text-white/80"
                        }`}
                      >
                        {vitals.batteryCharging ? (
                          <BatteryCharging className="h-3 w-3 shrink-0" />
                        ) : pct <= 20 ? (
                          <BatteryLow className="h-3 w-3 shrink-0" />
                        ) : (
                          <BatteryFull className="h-3 w-3 shrink-0" />
                        )}
                        {pct}%
                      </span>
                    );
                  } else if (slot.kind === "files") {
                    content = (
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-white/80 tabular-nums">
                        <FolderOpen className="h-3 w-3 shrink-0 text-[#6ea8fe]" />
                        {files.length}
                      </span>
                    );
                  } else if (slot.kind === "inbox") {
                    content = (
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-white/80 tabular-nums">
                        <Inbox className="h-3 w-3 shrink-0 text-[#ffb340]" />
                        {unreadInboxCount}
                      </span>
                    );
                  } else if (slot.kind === "vitals") {
                    const ramLabel =
                      vitals.ramUsedGb > 0
                        ? `${Math.round(vitals.ramUsedGb)}G`
                        : "--";
                    content = (
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-white/78 tabular-nums">
                        <Cpu className="h-3 w-3 shrink-0 text-white/55" />
                        {vitals.timestamp > 0
                          ? `${vitals.cpuPercent}% · ${ramLabel}`
                          : "--%"}
                      </span>
                    );
                  }

                  if (!content) return null;
                  return (
                    <button
                      type="button"
                      onClick={onSlotClick}
                      className="inline-flex items-center rounded-md px-1 py-0.5 transition-colors hover:bg-white/[0.08] focus:outline-none"
                    >
                      {content}
                    </button>
                  );
                };

                const singleCentered =
                  idlePillResolution.layout === "single" &&
                  !hasLeftIdleIndicators &&
                  !hasRightIdleIndicators;

                if (singleCentered) {
                  return (
                    <div className="flex w-full items-center justify-center">
                      {renderIdleSlot(idlePillResolution.left ?? idlePillResolution.right)}
                    </div>
                  );
                }

                return (
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="flex shrink-0 items-center gap-1.5">
                      {settings.showPrivacyDots && privacy.micActive && (
                        <span
                          title={`Microphone: ${privacy.micApps.join(", ")}`}
                          className="h-2 w-2 rounded-full bg-[#ffb340] shadow-[0_0_8px_rgba(255,179,64,0.8)]"
                        />
                      )}
                      {settings.showPrivacyDots && privacy.camActive && (
                        <span
                          title={`Camera: ${privacy.camApps.join(", ")}`}
                          className="h-2 w-2 rounded-full bg-[#5dd879] shadow-[0_0_8px_rgba(93,216,121,0.8)]"
                        />
                      )}
                      {controls.keepAwakeActive && (
                        <span
                          title="Keep Awake active"
                          className="flex items-center text-[#ffb340]"
                        >
                          <Coffee className="h-3 w-3" />
                        </span>
                      )}
                      {renderIdleSlot(idlePillResolution.left)}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {renderIdleSlot(idlePillResolution.right)}
                      {agents.activePrompt && (
                        <span
                          title={agents.activePrompt.title}
                          className="h-2 w-2 rounded-full bg-[#ffb340]"
                        />
                      )}
                    </div>
                  </div>
                );
              })()}
            </motion.div>
          ) : (
            <motion.div
              key="expanded-shell"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="relative flex h-full w-full flex-col"
            >
              {/* Subtle top collapse hit strip */}
              <Tooltip label="Collapse island" side="bottom">
                <button
                  type="button"
                  aria-label="Close the island"
                  onClick={(e) => {
                    e.stopPropagation();
                    onExpandedChange(false);
                  }}
                  className="group absolute top-0 left-1/2 z-20 flex h-4 w-24 -translate-x-1/2 items-center justify-center focus:outline-none"
                >
                  <span className="h-[3px] w-8 rounded-full bg-white/15 transition-[transform,background-color] duration-150 ease-out group-hover:scale-x-[1.35] group-hover:bg-white/35" />
                </button>
              </Tooltip>

              {/* Main Widget Viewport + Right Dot Rail */}
              <div className="flex h-full w-full items-stretch pt-3 pb-3 pl-4 pr-2.5">
                <div className="relative min-w-0 flex-1 overflow-hidden pr-2">
                  <AnimatePresence
                    mode="popLayout"
                    initial={false}
                    custom={widgetTransition}
                  >
                    <motion.div
                      key={effectiveWidget}
                      custom={widgetTransition}
                      variants={WIDGET_DIRECTIONAL_VARIANTS}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      transformTemplate={crispTransformTemplate}
                      className="h-full w-full"
                    >
                      {effectiveWidget === "clock" && (
                        <ClockWidget
                          cities={settings.worldCities}
                          timeFormat={settings.idlePill.timeFormat}
                          onTimeFormatChange={(timeFormat) =>
                            adapter
                              .updateSettings({
                                idlePill: { ...settings.idlePill, timeFormat },
                              })
                              .catch(() => {})
                          }
                          onOpenSettings={openSettings}
                        />
                      )}
                      {effectiveWidget === "now-playing" && (
                        <NowPlayingWidget
                          media={media}
                          onControl={handleMediaControl}
                          onSeek={handleMediaSeek}
                          onAppVolume={handleMediaAppVolume}
                          onFocusApp={handleFocusMediaApp}
                          onSelectSession={
                            adapter.selectMediaSession
                              ? handleSelectMediaSession
                              : undefined
                          }
                          onLyricsOffsetChange={handleLyricsOffset}
                          onRetryLyrics={handleRetryLyrics}
                        />
                      )}
                      {effectiveWidget === "focus-timer" && (
                        <FocusTimerWidget
                          settings={settings.focus}
                          state={focusTimer}
                          onUpdateFocusSettings={(patch) =>
                            adapter.updateSettings({
                              focus: { ...settings.focus, ...patch },
                            })
                          }
                          onStateChange={setFocusTimer}
                          onZenOverlayChange={(active) =>
                            adapter.setZenOverlay(
                              active && settings.focus.zenDimScreen,
                              settings.focus.zenDimOpacity,
                              settings.focus.zenTintColor
                            )
                          }
                          onOpenSettings={openSettings}
                        />
                      )}
                      {effectiveWidget === "notes" && (
                        <NotesWidget
                          notes={notes}
                          wide={settings.size === "wide"}
                          onUpsert={handleUpsertNote}
                          onDelete={handleDeleteNote}
                          onExpandNote={handleExpandNote}
                        />
                      )}
                      {effectiveWidget === "inbox" && (
                        <InboxWidget
                          notifications={notifications}
                          onDismiss={(id) => adapter.dismissNotification(id)}
                          onClear={() => adapter.clearNotifications()}
                          onOpenApp={(id) => adapter.openNotificationApp(id)}
                          onOpenSettings={openSettings}
                        />
                      )}
                      {effectiveWidget === "clipboard" && (
                        <ClipboardWidget
                          items={clipboard.items}
                          paused={clipboard.paused}
                          onCopy={(id) => adapter.copyClipboardItem(id)}
                          onInspectImage={handleInspectClipboardImage}
                          onEditText={handleEditClipboardText}
                          onTogglePin={(id) => adapter.togglePinClipboard(id)}
                          onDelete={(id) => adapter.deleteClipboardItem(id)}
                          onClear={(keepPinned) => adapter.clearClipboard(keepPinned)}
                          onSetPaused={(p) => adapter.setClipboardPaused(p)}
                          onOpenSettings={openSettings}
                        />
                      )}
                      {effectiveWidget === "volume-mixer" && (
                        <VolumeMixerWidget
                          audio={audio}
                          wide={settings.size === "wide"}
                          onMasterChange={handleMasterVol}
                          onInputChange={handleInputVol}
                          onAppChange={handleAppVol}
                          onDeviceChange={handleDeviceChange}
                        />
                      )}
                      {effectiveWidget === "controls" && (
                        <QuickControlsWidget
                          state={controls}
                          onSetKeepAwake={handleSetKeepAwake}
                          onSetBrightness={handleSetBrightness}
                          onSetRadio={handleSetRadio}
                          onToggleMicMute={handleToggleMicMute}
                          onSystemAction={handleSystemAction}
                          onStartEyedropper={handleStartEyedropper}
                        />
                      )}
                      {effectiveWidget === "weather" && (
                        <WeatherWidget
                          weather={weather}
                          unit={settings.weather.unit}
                          onToggleUnit={handleToggleWeatherUnit}
                          onRefresh={handleRefreshWeather}
                          onSearchCities={handleSearchWeatherCities}
                          onDetectCity={handleDetectWeatherCity}
                          onSelectCity={handleSelectWeatherCity}
                        />
                      )}
                      {effectiveWidget === "vitals" && (
                        <SystemVitalsWidget
                          vitals={vitals}
                          onTerminateProcess={handleTerminateProcess}
                        />
                      )}
                      {effectiveWidget === "coding-agents" && (
                        <CodingAgentsWidget
                          state={agents}
                          onRespond={handleRespondAgent}
                          onFocusWindow={handleFocusAgent}
                        />
                      )}
                      {effectiveWidget === "files" && (
                        <FilesWidget
                          files={files}
                          onPickFiles={handlePickFiles}
                          onRemoveFiles={(ids) => adapter.removePinnedFiles(ids)}
                          onClearFiles={
                            adapter.clearPinnedFiles
                              ? () => adapter.clearPinnedFiles!()
                              : undefined
                          }
                          onStartNativeDrag={
                            adapter.startNativeFileDrag
                              ? (ids) => {
                                  adapter.startNativeFileDrag!(ids).catch(() => {});
                                }
                              : undefined
                          }
                          onOpenFile={(id) => adapter.openPinnedFile(id)}
                          onRevealFile={
                            adapter.revealPinnedFile
                              ? (id) => adapter.revealPinnedFile!(id)
                              : undefined
                          }
                          onInspectImage={handleInspectFileImage}
                          onCopyFiles={(ids) => adapter.copyPinnedFiles(ids)}
                        />
                      )}
                    </motion.div>
                  </AnimatePresence>
                </div>

                {effectiveDragOver && (
                  <div className="pointer-events-none absolute inset-2.5 z-20 flex flex-col items-center justify-center gap-1 rounded-[20px] border border-dashed border-[#6ea8fe]/75 bg-[#0a0a0a]/92 text-center backdrop-blur-sm">
                    <div className="flex items-center gap-2 text-[13px] font-semibold text-white">
                      <span className="h-2 w-2 rounded-full bg-[#6ea8fe] shadow-[0_0_8px_rgba(110,168,254,0.9)]" />
                      <span>{dragPromptTitle}</span>
                    </div>
                    <span className="text-[11px] text-white/55">
                      Release to keep within reach
                    </span>
                  </div>
                )}

                {/* Right vertical dot navigation rail (gliding GPU active capsule) */}
                <LayoutGroup id={railLayoutId}>
                  <nav
                    aria-label="Island widgets"
                    className={`flex shrink-0 flex-col items-center justify-center pl-1 ${
                      visibleWidgets.length > 9 ? "gap-[3px]" : "gap-1.5"
                    }`}
                  >
                    {visibleWidgets.map((wid) => {
                      const isActive = wid === effectiveWidget;
                      const compact = visibleWidgets.length > 9;
                      return (
                        <Tooltip
                          key={wid}
                          label={WIDGET_META[wid].label}
                          side="right"
                          delayMs={120}
                        >
                          <button
                            type="button"
                            aria-label={WIDGET_META[wid].label}
                            aria-current={isActive ? "page" : undefined}
                            onClick={() => switchWidgetWithMotion(wid, "pointer")}
                            className={`group relative flex items-center justify-center focus:outline-none ${
                              compact ? "h-2.5 w-2.5" : "h-3 w-3"
                            }`}
                          >
                            <span
                              className={`block rounded-full transition-[transform,background-color,opacity] duration-150 ease-out ${
                                compact ? "h-[3.5px] w-[3.5px]" : "h-1 w-1"
                              } ${
                                isActive
                                  ? "opacity-0"
                                  : "bg-white/28 group-hover:scale-[1.45] group-hover:bg-white/65"
                              }`}
                            />
                            {isActive && (
                              <motion.span
                                layoutId="island-rail-active-dot"
                                transition={RAIL_CAPSULE_SPRING}
                                className={`pointer-events-none absolute rounded-full bg-white/95 ${
                                  compact ? "h-[8px] w-[4px]" : "h-[10px] w-[4.5px]"
                                }`}
                              />
                            )}
                          </button>
                        </Tooltip>
                      );
                    })}
                  </nav>
                </LayoutGroup>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {isNotch && (
        <NotchEar side="end" color={settings.backgroundColor} edge={settings.edge} />
      )}

      {!adapter.openPreviewWindow && (
        <PreviewModal
          request={modalPreview}
          clipboardItems={clipboard.items}
          notes={notes}
          onClose={() => setModalPreview(null)}
          onCopyClipboard={(id) => adapter.copyClipboardItem(id)}
          onUpdateClipboardText={async (id, text) => {
            await adapter.updateClipboardItem(id, text);
          }}
          onTogglePinClipboard={(id) => adapter.togglePinClipboard(id)}
          onDeleteClipboard={(id) => adapter.deleteClipboardItem(id)}
          onUpsertNote={handleUpsertNote}
          onDeleteNote={handleDeleteNote}
        />
      )}
    </div>
  );
}
