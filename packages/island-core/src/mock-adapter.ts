import type { IslandBackendAdapter } from "./adapter";
import {
  DEFAULT_SETTINGS,
  createDemoAudioState,
  createDemoClipboard,
  createDemoCodingAgents,
  createDemoMediaState,
  createDemoNotes,
  createDemoNotifications,
  createDemoPinnedFiles,
  createDemoQuickControls,
  createDemoSystemVitals,
  createDemoWeatherState,
} from "./defaults";
import type {
  AgentPromptResponse,
  AudioState,
  ClipboardItem,
  CodingAgentsState,
  HotkeyStatus,
  InboxNotification,
  IslandEvent,
  LiveHudEvent,
  MediaState,
  MonitorInfo,
  NaphIsleSettings,
  NoteItem,
  NoteUpsert,
  PinnedFile,
  PrivacyDotsState,
  QuickControlsState,
  SystemVitalsState,
  UpdateCheckResult,
  WeatherCityResult,
  WeatherState,
} from "./types";

export class MockIslandAdapter implements IslandBackendAdapter {
  readonly mode = "simulator" as const;

  private settings: NaphIsleSettings = structuredClone(DEFAULT_SETTINGS);
  private mediaSources: MediaState[] = [];
  private activeMediaSourceId = "Spotify.exe";
  private media: MediaState = createDemoMediaState();
  private audio: AudioState = createDemoAudioState();
  private notes: NoteItem[] = createDemoNotes();
  private notifications: InboxNotification[] = createDemoNotifications();
  private clipboard: ClipboardItem[] = createDemoClipboard();
  private clipboardPaused = false;
  private files: PinnedFile[] = createDemoPinnedFiles();
  private agents: CodingAgentsState = createDemoCodingAgents();
  private privacy: PrivacyDotsState = {
    micActive: false,
    micApps: [],
    camActive: false,
    camApps: [],
  };
  private controls: QuickControlsState = createDemoQuickControls();
  private weather: WeatherState = createDemoWeatherState();
  private vitals: SystemVitalsState = createDemoSystemVitals();
  private vitalsPolling = false;

  private listeners = new Set<(event: IslandEvent) => void>();
  private mediaTickHandle: ReturnType<typeof setInterval> | null = null;
  private vitalsTickHandle: ReturnType<typeof setInterval> | null = null;
  private keepAwakeTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // Configure demo weather city in simulator settings so closed-pill temp works out of the box
    this.settings.weather = {
      ...this.settings.weather,
      city: "San Francisco",
      admin1: "California",
      country: "US",
      latitude: 37.7749,
      longitude: -122.4194,
    };
    const primary = createDemoMediaState();
    const secondary: MediaState = {
      ...createDemoMediaState(),
      title: "Midnight Rain on Glass",
      artist: "Kairo Synthworks",
      album: "Night Sessions",
      sourceApp: "Brave.Demo",
      sourceKey: "youtube-music",
      sourceLabel: "YouTube Music",
      artworkUrl: null,
      isPlaying: false,
      positionSec: 38,
      durationSec: 194,
      appVolume: 82,
      lyrics: [],
      lyricsSynced: false,
      lyricsStatus: "unavailable",
    };
    this.mediaSources = [
      { ...primary, sourceApp: "Spotify.exe", sourceKey: "spotify", sourceLabel: "Spotify" },
      secondary,
    ];
    this.activeMediaSourceId = "Spotify.exe";
    this.media = this.buildCompositeMediaState();
    this.startMediaLoop();
  }

  private buildCompositeMediaState(): MediaState {
    const active =
      this.mediaSources.find((s) => s.sourceApp === this.activeMediaSourceId) ??
      this.mediaSources[0] ??
      this.media;
    const sessions = this.mediaSources
      .map((s) => ({
        id: s.sourceApp,
        sourceKey: s.sourceKey ?? "media",
        sourceLabel: s.sourceLabel ?? s.sourceApp,
        sourceIconUrl: s.sourceIconUrl ?? null,
        title: s.title,
        artist: s.artist,
        isPlaying: s.isPlaying,
      }))
      .sort((a, b) => Number(b.isPlaying) - Number(a.isPlaying));
    return {
      ...active,
      activeSessionId: active.sourceApp,
      sessions,
    };
  }

  private syncActiveMedia(updater: (cur: MediaState) => MediaState): void {
    this.mediaSources = this.mediaSources.map((s) =>
      s.sourceApp === this.activeMediaSourceId ? updater(s) : s
    );
    this.media = this.buildCompositeMediaState();
    this.emit({ type: "media", payload: { ...this.media } });
  }

  private emit(event: IslandEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  private startMediaLoop(): void {
    if (this.mediaTickHandle) return;
    this.mediaTickHandle = setInterval(() => {
      let anyPlaying = false;
      this.mediaSources = this.mediaSources.map((s) => {
        if (!s.isPlaying) return s;
        anyPlaying = true;
        const nextPos = s.positionSec + 1;
        return nextPos >= s.durationSec
          ? { ...s, positionSec: 0, isPlaying: s.repeat !== "off" }
          : { ...s, positionSec: nextPos };
      });
      if (!anyPlaying) return;
      this.media = this.buildCompositeMediaState();
      this.emit({ type: "media", payload: { ...this.media } });
    }, 1000);
  }

  dispose(): void {
    if (this.mediaTickHandle) {
      clearInterval(this.mediaTickHandle);
      this.mediaTickHandle = null;
    }
    if (this.vitalsTickHandle) {
      clearInterval(this.vitalsTickHandle);
      this.vitalsTickHandle = null;
    }
    if (this.keepAwakeTimer) {
      clearTimeout(this.keepAwakeTimer);
      this.keepAwakeTimer = null;
    }
    this.listeners.clear();
  }

  resetDemo(): void {
    this.settings = structuredClone(DEFAULT_SETTINGS);
    this.settings.weather = {
      ...this.settings.weather,
      city: "San Francisco",
      admin1: "California",
      country: "US",
      latitude: 37.7749,
      longitude: -122.4194,
    };
    this.media = createDemoMediaState();
    this.audio = createDemoAudioState();
    this.notes = createDemoNotes();
    this.notifications = createDemoNotifications();
    this.clipboard = createDemoClipboard();
    this.clipboardPaused = false;
    this.files = createDemoPinnedFiles();
    this.agents = createDemoCodingAgents();
    this.privacy = { micActive: false, micApps: [], camActive: false, camApps: [] };
    this.controls = createDemoQuickControls();
    this.weather = createDemoWeatherState();
    this.vitals = createDemoSystemVitals();

    this.emit({ type: "settings", payload: structuredClone(this.settings) });
    this.emit({ type: "media", payload: { ...this.media } });
    this.emit({ type: "audio", payload: structuredClone(this.audio) });
    this.emit({ type: "notes", payload: structuredClone(this.notes) });
    this.emit({ type: "notifications", payload: structuredClone(this.notifications) });
    this.emit({
      type: "clipboard",
      payload: { items: structuredClone(this.clipboard), paused: this.clipboardPaused },
    });
    this.emit({ type: "files", payload: structuredClone(this.files) });
    this.emit({ type: "agents", payload: structuredClone(this.agents) });
    this.emit({ type: "privacy", payload: { ...this.privacy } });
    this.emit({ type: "quick-controls", payload: { ...this.controls } });
    this.emit({ type: "weather", payload: structuredClone(this.weather) });
    this.emit({ type: "vitals", payload: structuredClone(this.vitals) });
  }

  async getSettings(): Promise<NaphIsleSettings> {
    return structuredClone(this.settings);
  }

  async updateSettings(patch: Partial<NaphIsleSettings>): Promise<NaphIsleSettings> {
    this.settings = {
      ...this.settings,
      ...patch,
      focus: patch.focus
        ? { ...this.settings.focus, ...patch.focus }
        : this.settings.focus,
      liveHuds: patch.liveHuds
        ? { ...this.settings.liveHuds, ...patch.liveHuds }
        : this.settings.liveHuds,
      weather: patch.weather
        ? { ...this.settings.weather, ...patch.weather }
        : this.settings.weather,
      idlePill: patch.idlePill
        ? { ...this.settings.idlePill, ...patch.idlePill }
        : this.settings.idlePill,
      globalHotkey: patch.globalHotkey
        ? { ...this.settings.globalHotkey, ...patch.globalHotkey }
        : this.settings.globalHotkey,
    };
    this.emit({ type: "settings", payload: structuredClone(this.settings) });
    return structuredClone(this.settings);
  }

  async resetSettings(): Promise<NaphIsleSettings> {
    this.settings = structuredClone(DEFAULT_SETTINGS);
    this.settings.weather = {
      ...this.settings.weather,
      city: "San Francisco",
      admin1: "California",
      country: "US",
      latitude: 37.7749,
      longitude: -122.4194,
    };
    this.emit({ type: "settings", payload: structuredClone(this.settings) });
    return structuredClone(this.settings);
  }

  async getHotkeyStatus(): Promise<HotkeyStatus> {
    return {
      enabled: this.settings.globalHotkey.enabled,
      shortcut: this.settings.globalHotkey.shortcut,
      registered: this.settings.globalHotkey.enabled,
      error: null,
    };
  }

  async listMonitors(): Promise<MonitorInfo[]> {
    return [
      { id: "display-1", name: "Primary Display", width: 2560, height: 1440, isPrimary: true },
    ];
  }

  async setIslandExpanded(): Promise<void> {}
  async openSettingsWindow(): Promise<void> {}
  async setZenOverlay(): Promise<void> {}

  async getMediaState(): Promise<MediaState> {
    this.media = this.buildCompositeMediaState();
    return { ...this.media };
  }

  async selectMediaSession(sessionId: string): Promise<void> {
    if (this.mediaSources.some((s) => s.sourceApp === sessionId)) {
      this.activeMediaSourceId = sessionId;
      this.media = this.buildCompositeMediaState();
      this.emit({ type: "media", payload: { ...this.media } });
    }
  }

  async mediaControl(
    action: "play" | "pause" | "toggle" | "next" | "prev" | "shuffle" | "repeat"
  ): Promise<void> {
    const tracks = [
      { title: "Good Vibe Background Music", artist: "NaphIsle Studio Sessions", durationSec: 150 },
      { title: "Midnight Rain on Glass", artist: "Kairo Synthworks", durationSec: 194 },
      { title: "Clear Desk, Warm Coffee", artist: "Lo-Fi Architecture", durationSec: 172 },
    ];
    this.syncActiveMedia((cur) => {
      const currentIndex = Math.max(
        0,
        tracks.findIndex((t) => t.title === cur.title)
      );
      if (action === "play") return { ...cur, isPlaying: true };
      if (action === "pause") return { ...cur, isPlaying: false };
      if (action === "toggle") return { ...cur, isPlaying: !cur.isPlaying };
      if (action === "shuffle") return { ...cur, shuffle: !cur.shuffle };
      if (action === "repeat") {
        const order: MediaState["repeat"][] = ["off", "all", "one"];
        const next = order[(order.indexOf(cur.repeat) + 1) % order.length] ?? "off";
        return { ...cur, repeat: next };
      }
      if (action === "next" || action === "prev") {
        const delta = action === "next" ? 1 : -1;
        const nextTrack = tracks[(currentIndex + delta + tracks.length) % tracks.length]!;
        return {
          ...cur,
          title: nextTrack.title,
          artist: nextTrack.artist,
          durationSec: nextTrack.durationSec,
          positionSec: 0,
          isPlaying: true,
        };
      }
      return cur;
    });
  }

  async mediaSeek(positionSec: number): Promise<void> {
    this.syncActiveMedia((cur) => ({
      ...cur,
      positionSec: Math.max(0, Math.min(cur.durationSec, Math.round(positionSec))),
    }));
  }

  async setMediaAppVolume(volume: number, muted?: boolean): Promise<void> {
    this.syncActiveMedia((cur) => ({
      ...cur,
      appVolume: Math.max(0, Math.min(100, Math.round(volume))),
      appMuted: muted ?? cur.appMuted,
    }));
  }

  async focusMediaApp(): Promise<void> {}

  async setLyricsOffset(offsetMs: number): Promise<void> {
    this.syncActiveMedia((cur) => ({
      ...cur,
      lyricsOffsetMs: Math.max(-30_000, Math.min(30_000, Math.round(offsetMs))),
    }));
  }

  async retryLyrics(): Promise<void> {
    this.emit({ type: "media", payload: { ...this.media, lyricsStatus: "ready" } });
  }

  async getAudioState(): Promise<AudioState> {
    return structuredClone(this.audio);
  }

  async setMasterVolume(volume: number, muted?: boolean): Promise<void> {
    const clamped = Math.max(0, Math.min(100, Math.round(volume)));
    this.audio = {
      ...this.audio,
      masterVolume: clamped,
      masterMuted: muted ?? this.audio.masterMuted,
    };
    this.emit({ type: "audio", payload: structuredClone(this.audio) });
    this.emit({
      type: "volume-hud",
      payload: {
        volume: this.audio.masterVolume,
        muted: this.audio.masterMuted,
        timestamp: Date.now(),
      },
    });
  }

  async setInputVolume(volume: number, muted?: boolean): Promise<void> {
    this.audio = {
      ...this.audio,
      inputVolume: Math.max(0, Math.min(100, Math.round(volume))),
      inputMuted: muted ?? this.audio.inputMuted,
    };
    this.emit({ type: "audio", payload: structuredClone(this.audio) });
  }

  async setAppVolume(sessionId: string, volume: number, muted?: boolean): Promise<void> {
    const clamped = Math.max(0, Math.min(100, Math.round(volume)));
    this.audio = {
      ...this.audio,
      sessions: this.audio.sessions.map((s) =>
        s.id === sessionId
          ? { ...s, volume: clamped, muted: muted ?? s.muted }
          : s
      ),
    };
    this.emit({ type: "audio", payload: structuredClone(this.audio) });
  }

  async setOutputDevice(deviceId: string): Promise<void> {
    this.audio = {
      ...this.audio,
      activeDeviceId: deviceId,
      devices: this.audio.devices.map((d) => ({
        ...d,
        isDefault: d.id === deviceId,
      })),
    };
    this.emit({ type: "audio", payload: structuredClone(this.audio) });
  }

  async listNotes(): Promise<NoteItem[]> {
    return structuredClone(this.notes);
  }

  async upsertNote(note: NoteUpsert): Promise<NoteItem> {
    const now = Date.now();
    const existingIndex = note.id
      ? this.notes.findIndex((n) => n.id === note.id)
      : -1;
    let saved: NoteItem;
    if (existingIndex >= 0) {
      const prev = this.notes[existingIndex]!;
      saved = {
        ...prev,
        title: note.title.slice(0, 120),
        body: note.body.slice(0, 20_000),
        pinned: note.pinned ?? prev.pinned,
        updatedAt: now,
      };
      this.notes[existingIndex] = saved;
    } else {
      saved = {
        id: `note-${now}-${Math.random().toString(36).slice(2, 6)}`,
        title: note.title.slice(0, 120) || "Untitled note",
        body: note.body.slice(0, 20_000),
        pinned: note.pinned ?? false,
        createdAt: now,
        updatedAt: now,
      };
      this.notes = [saved, ...this.notes];
    }
    this.emit({ type: "notes", payload: structuredClone(this.notes) });
    return structuredClone(saved);
  }

  async deleteNote(id: string): Promise<void> {
    this.notes = this.notes.filter((n) => n.id !== id);
    this.emit({ type: "notes", payload: structuredClone(this.notes) });
  }

  async listNotifications(): Promise<InboxNotification[]> {
    return structuredClone(this.notifications);
  }

  async dismissNotification(id: string): Promise<void> {
    this.notifications = this.notifications.filter((n) => n.id !== id);
    this.emit({ type: "notifications", payload: structuredClone(this.notifications) });
  }

  async clearNotifications(): Promise<void> {
    this.notifications = [];
    this.emit({ type: "notifications", payload: [] });
  }

  async openNotificationApp(id: string): Promise<void> {
    this.notifications = this.notifications.map((n) =>
      n.id === id ? { ...n, read: true } : n
    );
    this.emit({ type: "notifications", payload: structuredClone(this.notifications) });
  }

  async triggerTestNotification(
    partial?: Partial<InboxNotification>
  ): Promise<void> {
    const incoming: InboxNotification = {
      id: `notif-${Date.now()}`,
      appName: partial?.appName ?? "Phone Link",
      appKey: partial?.appKey ?? "phone-link",
      title: partial?.title ?? "Jamie",
      body: partial?.body ?? "Running 5 min late, save me a seat",
      timestamp: Date.now(),
      read: false,
    };
    this.notifications = [incoming, ...this.notifications];
    this.emit({ type: "notifications", payload: structuredClone(this.notifications) });
    this.emit({ type: "notification-banner", payload: incoming });
  }

  async listClipboard(): Promise<{ items: ClipboardItem[]; paused: boolean }> {
    return { items: structuredClone(this.clipboard), paused: this.clipboardPaused };
  }

  async copyClipboardItem(id: string): Promise<void> {
    const item = this.clipboard.find((c) => c.id === id);
    if (!item) return;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(item.text).catch(() => {});
    }
  }

  async updateClipboardItem(id: string, text: string): Promise<ClipboardItem> {
    const trimmed = text.trimEnd();
    const isUrl =
      ! /\s/.test(trimmed.trim()) &&
      (trimmed.trim().startsWith("http://") || trimmed.trim().startsWith("https://"));
    let updated: ClipboardItem | undefined;
    this.clipboard = this.clipboard.map((c) => {
      if (c.id !== id) return c;
      updated = {
        ...c,
        kind: c.kind === "text" || c.kind === "link" ? (isUrl ? "link" : "text") : c.kind,
        text: trimmed,
        timestamp: Date.now(),
      };
      return updated;
    });
    this.emit({
      type: "clipboard",
      payload: { items: structuredClone(this.clipboard), paused: this.clipboardPaused },
    });
    if (!updated) {
      throw new Error(`Clipboard item ${id} not found`);
    }
    return structuredClone(updated);
  }

  async getClipboardFullImage(id: string): Promise<string | null> {
    return this.clipboard.find((c) => c.id === id)?.previewUrl ?? null;
  }

  async getPinnedFileFullImage(id: string): Promise<string | null> {
    return this.files.find((f) => f.id === id)?.thumbnailUrl ?? null;
  }

  async togglePinClipboard(id: string): Promise<void> {
    this.clipboard = this.clipboard.map((c) =>
      c.id === id ? { ...c, pinned: !c.pinned } : c
    );
    this.emit({
      type: "clipboard",
      payload: { items: structuredClone(this.clipboard), paused: this.clipboardPaused },
    });
  }

  async deleteClipboardItem(id: string): Promise<void> {
    this.clipboard = this.clipboard.filter((c) => c.id !== id);
    this.emit({
      type: "clipboard",
      payload: { items: structuredClone(this.clipboard), paused: this.clipboardPaused },
    });
  }

  async clearClipboard(keepPinned: boolean): Promise<void> {
    this.clipboard = keepPinned ? this.clipboard.filter((c) => c.pinned) : [];
    this.emit({
      type: "clipboard",
      payload: { items: structuredClone(this.clipboard), paused: this.clipboardPaused },
    });
  }

  async setClipboardPaused(paused: boolean): Promise<void> {
    this.clipboardPaused = paused;
    this.emit({
      type: "clipboard",
      payload: { items: structuredClone(this.clipboard), paused: this.clipboardPaused },
    });
  }

  async listPinnedFiles(): Promise<PinnedFile[]> {
    return structuredClone(this.files);
  }

  async addPinnedFiles(paths: string[]): Promise<PinnedFile[]> {
    const now = Date.now();
    const added: PinnedFile[] = paths.map((p, idx) => {
      const cleanName = p.split(/[\\/]/).pop() || `file-${idx + 1}`;
      const ext = cleanName.includes(".") ? cleanName.split(".").pop()!.toLowerCase() : "";
      return {
        id: `file-${now}-${idx}`,
        path: p,
        name: cleanName,
        extension: ext,
        sizeBytes: 42_000,
        isImage: ["png", "jpg", "jpeg", "webp", "gif"].includes(ext),
        thumbnailUrl: null,
        addedAt: now,
      };
    });
    this.files = [...added, ...this.files];
    this.emit({ type: "files", payload: structuredClone(this.files) });
    return structuredClone(this.files);
  }

  async removePinnedFiles(ids: string[]): Promise<void> {
    const set = new Set(ids);
    this.files = this.files.filter((f) => !set.has(f.id));
    this.emit({ type: "files", payload: structuredClone(this.files) });
  }

  async openPinnedFile(): Promise<void> {}
  async copyPinnedFiles(): Promise<void> {}
  async clearPinnedFiles(): Promise<void> {
    this.files = [];
    this.emit({ type: "files", payload: [] });
  }

  async getCodingAgentsState(): Promise<CodingAgentsState> {
    return structuredClone(this.agents);
  }

  async respondToAgentPrompt(
    promptId: string,
    answer: AgentPromptResponse
  ): Promise<void> {
    if (this.agents.activePrompt?.id !== promptId) return;
    const chosen =
      this.agents.activePrompt.options.find((o) => o.id === answer.optionId)?.label ??
      answer.customText ??
      "Custom answer";
    this.agents = {
      ...this.agents,
      activePrompt: null,
      sessions: this.agents.sessions.map((s) =>
        s.id === "sess-claude-1"
          ? {
              ...s,
              status: "working",
              startedAt: Date.now(),
              summary: `Going with ${chosen.toLowerCase()}. Working in ${s.workspace}.`,
            }
          : s
      ),
    };
    this.emit({ type: "agents", payload: structuredClone(this.agents) });
  }

  async focusAgentWindow(): Promise<void> {}

  async getPrivacyDots(): Promise<PrivacyDotsState> {
    return { ...this.privacy };
  }

  async getQuickControlsState(): Promise<QuickControlsState> {
    return { ...this.controls, micMuted: this.audio.inputMuted };
  }

  async setKeepAwake(
    active: boolean,
    durationMinutes?: number | null
  ): Promise<QuickControlsState> {
    if (this.keepAwakeTimer) {
      clearTimeout(this.keepAwakeTimer);
      this.keepAwakeTimer = null;
    }
    const until =
      active && durationMinutes && durationMinutes > 0
        ? Date.now() + durationMinutes * 60_000
        : null;
    this.controls = {
      ...this.controls,
      keepAwakeActive: active,
      keepAwakeUntilMs: until,
      keepAwakeDurationMin: active ? (durationMinutes ?? null) : null,
    };
    if (until) {
      this.keepAwakeTimer = setTimeout(() => {
        this.controls = {
          ...this.controls,
          keepAwakeActive: false,
          keepAwakeUntilMs: null,
          keepAwakeDurationMin: null,
        };
        this.emit({ type: "quick-controls", payload: { ...this.controls } });
      }, Math.max(1000, until - Date.now()));
    }
    this.emit({ type: "quick-controls", payload: { ...this.controls } });
    return { ...this.controls };
  }

  async setBrightness(level: number): Promise<QuickControlsState> {
    const clamped = Math.max(5, Math.min(100, Math.round(level)));
    this.controls = { ...this.controls, brightness: clamped };
    this.emit({ type: "quick-controls", payload: { ...this.controls } });
    if (this.settings.liveHuds.brightness) {
      this.emit({
        type: "live-hud",
        payload: { kind: "brightness", level: clamped, timestamp: Date.now() },
      });
    }
    return { ...this.controls };
  }

  async setRadioEnabled(
    kind: "wifi" | "bluetooth",
    enabled: boolean
  ): Promise<QuickControlsState> {
    if (kind === "wifi") {
      this.controls = { ...this.controls, wifiEnabled: enabled };
    } else {
      this.controls = { ...this.controls, bluetoothEnabled: enabled };
      if (this.settings.liveHuds.bluetooth) {
        this.emit({
          type: "live-hud",
          payload: {
            kind: "bluetooth",
            deviceName: "Sony WH-1000XM5",
            connected: enabled,
            batteryPercent: enabled ? 88 : null,
            timestamp: Date.now(),
          },
        });
      }
    }
    this.emit({ type: "quick-controls", payload: { ...this.controls } });
    return { ...this.controls };
  }

  async runSystemAction(action: "lock" | "sleep" | "snip"): Promise<void> {
    const labels: Record<typeof action, string> = {
      lock: "Workstation lock simulated",
      sleep: "Sleep mode simulated",
      snip: "Snipping Tool triggered",
    };
    await this.triggerTestNotification({
      appName: "NaphIsle",
      appKey: "naphisle",
      title: "Quick Controls",
      body: labels[action],
    });
  }

  async startColorEyedropper(): Promise<void> {
    const palette = ["#6EA8FE", "#2DD4BF", "#F59E0B", "#F472B6", "#A78BFA", "#34D399"];
    const picked = palette[Math.floor(Math.random() * palette.length)] ?? "#6EA8FE";
    const r = parseInt(picked.slice(1, 3), 16);
    const g = parseInt(picked.slice(3, 5), 16);
    const b = parseInt(picked.slice(5, 7), 16);
    this.controls = {
      ...this.controls,
      eyedropperActive: false,
      eyedropperHex: null,
      lastPickedHex: picked,
    };
    this.clipboard = [
      {
        id: `clip-color-${Date.now()}`,
        kind: "text",
        text: picked,
        previewUrl: null,
        fileName: null,
        pinned: false,
        timestamp: Date.now(),
      },
      ...this.clipboard,
    ];
    this.emit({ type: "quick-controls", payload: { ...this.controls } });
    this.emit({
      type: "clipboard",
      payload: { items: structuredClone(this.clipboard), paused: this.clipboardPaused },
    });
    this.emit({
      type: "live-hud",
      payload: {
        kind: "color-picked",
        hex: picked,
        rgb: `rgb(${r}, ${g}, ${b})`,
        timestamp: Date.now(),
      },
    });
  }

  async cancelColorEyedropper(): Promise<void> {
    this.controls = { ...this.controls, eyedropperActive: false, eyedropperHex: null };
    this.emit({ type: "quick-controls", payload: { ...this.controls } });
  }

  async getWeatherState(): Promise<WeatherState> {
    return structuredClone(this.weather);
  }

  async searchWeatherCities(query: string): Promise<WeatherCityResult[]> {
    const q = query.trim().toLowerCase();
    const catalog: WeatherCityResult[] = [
      { name: "San Francisco", admin1: "California", country: "US", latitude: 37.7749, longitude: -122.4194 },
      { name: "Tokyo", admin1: "Tokyo", country: "JP", latitude: 35.6762, longitude: 139.6503 },
      { name: "London", admin1: "England", country: "GB", latitude: 51.5072, longitude: -0.1276 },
      { name: "New York", admin1: "New York", country: "US", latitude: 40.7128, longitude: -74.006 },
      { name: "Manila", admin1: "Metro Manila", country: "PH", latitude: 14.5995, longitude: 120.9842 },
      { name: "Berlin", admin1: "Berlin", country: "DE", latitude: 52.52, longitude: 13.405 },
      { name: "Sydney", admin1: "New South Wales", country: "AU", latitude: -33.8688, longitude: 151.2093 },
    ];
    if (!q) return catalog.slice(0, 5);
    return catalog.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q) ||
        c.admin1.toLowerCase().includes(q)
    );
  }

  async detectWeatherCity(): Promise<WeatherCityResult | null> {
    return {
      name: "San Francisco",
      admin1: "California",
      country: "US",
      latitude: 37.7749,
      longitude: -122.4194,
    };
  }

  async setWeatherLocation(city: WeatherCityResult): Promise<WeatherState> {
    const baseTemp =
      city.name === "Tokyo"
        ? 14
        : city.name === "London"
          ? 11
          : city.name === "Manila"
            ? 30
            : city.name === "New York"
              ? 12
              : 17;
    this.settings = {
      ...this.settings,
      weather: {
        ...this.settings.weather,
        city: city.name,
        admin1: city.admin1,
        country: city.country,
        latitude: city.latitude,
        longitude: city.longitude,
      },
    };
    this.weather = {
      ...this.weather,
      status: "ready",
      city: city.name,
      region: [city.admin1, city.country].filter(Boolean).join(", "),
      tempC: baseTemp,
      feelsLikeC: baseTemp - 1,
      highC: baseTemp + 3,
      lowC: baseTemp - 4,
      hourly: this.weather.hourly.map((pt, i) => ({
        ...pt,
        tempC: baseTemp + (i === 2 ? 2 : i === 4 ? -1 : 0),
      })),
      updatedAt: Date.now(),
      errorMessage: null,
    };
    this.emit({ type: "settings", payload: structuredClone(this.settings) });
    this.emit({ type: "weather", payload: structuredClone(this.weather) });
    return structuredClone(this.weather);
  }

  async getSystemVitals(): Promise<SystemVitalsState> {
    return structuredClone(this.vitals);
  }

  async setVitalsPolling(active: boolean): Promise<void> {
    this.vitalsPolling = active;
    if (active && !this.vitalsTickHandle) {
      this.vitalsTickHandle = setInterval(() => {
        if (!this.vitalsPolling) return;
        const nextCpu = Math.max(
          8,
          Math.min(78, Math.round(this.vitals.cpuPercent + (Math.random() - 0.48) * 10))
        );
        const nextRamPct = Math.max(
          28,
          Math.min(68, Math.round(this.vitals.ramPercent + (Math.random() - 0.5) * 2))
        );
        const nextDown = Math.max(
          120,
          Math.round(this.vitals.netDownKbps + (Math.random() - 0.48) * 420)
        );
        const nextUp = Math.max(
          30,
          Math.round(this.vitals.netUpKbps + (Math.random() - 0.5) * 90)
        );
        this.vitals = {
          ...this.vitals,
          cpuPercent: nextCpu,
          ramPercent: nextRamPct,
          ramUsedGb: Number(((nextRamPct / 100) * this.vitals.ramTotalGb).toFixed(1)),
          netDownKbps: nextDown,
          netUpKbps: nextUp,
          cpuHistory: [...this.vitals.cpuHistory.slice(1), nextCpu],
          ramHistory: [...this.vitals.ramHistory.slice(1), nextRamPct],
          netHistory: [...this.vitals.netHistory.slice(1), nextDown + nextUp],
          timestamp: Date.now(),
        };
        this.emit({ type: "vitals", payload: structuredClone(this.vitals) });
      }, 2000);
    } else if (!active && this.vitalsTickHandle) {
      clearInterval(this.vitalsTickHandle);
      this.vitalsTickHandle = null;
    }
  }

  async terminateProcess(pid: number): Promise<void> {
    this.vitals = {
      ...this.vitals,
      topProcesses: this.vitals.topProcesses.filter((p) => p.pid !== pid),
      timestamp: Date.now(),
    };
    this.emit({ type: "vitals", payload: structuredClone(this.vitals) });
  }

  async triggerLiveHud(event: LiveHudEvent): Promise<void> {
    this.emit({ type: "live-hud", payload: event });
  }

  async getAppVersion(): Promise<string> {
    return "1.0.0";
  }

  async checkForUpdates(): Promise<UpdateCheckResult> {
    return {
      status: "up-to-date",
      currentVersion: "1.0.0",
      latestVersion: "1.0.0",
      releaseUrl: "https://github.com/naphiertech/NaphIsle/releases",
      releaseNotes: null,
      error: null,
    };
  }

  async installUpdate(): Promise<void> {}

  async openExternalUrl(url: string): Promise<void> {
    if (typeof window !== "undefined" && /^https?:\/\//i.test(url)) {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  }

  subscribe(listener: (event: IslandEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}
