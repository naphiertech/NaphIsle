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
  PreviewRequest,
  PrivacyDotsState,
  QuickControlsState,
  SystemVitalsState,
  UpdateCheckResult,
  WeatherCityResult,
  WeatherState,
} from "./types";

export interface IslandBackendAdapter {
  readonly mode: "desktop" | "simulator";

  getSettings(): Promise<NaphIsleSettings>;
  updateSettings(patch: Partial<NaphIsleSettings>): Promise<NaphIsleSettings>;
  resetSettings?(): Promise<NaphIsleSettings>;
  getHotkeyStatus?(): Promise<HotkeyStatus>;
  getAppVersion?(): Promise<string>;
  checkForUpdates?(): Promise<UpdateCheckResult>;
  installUpdate?(): Promise<void>;
  openExternalUrl?(url: string): Promise<void>;
  listMonitors(): Promise<MonitorInfo[]>;
  setIslandExpanded(
    expanded: boolean,
    bounds?: { width: number; height: number }
  ): Promise<void>;
  setEventPeekActive?(active: boolean): Promise<void>;
  openSettingsWindow(): Promise<void>;
  setZenOverlay(active: boolean, opacity?: number, tintColor?: string): Promise<void>;

  getMediaState(): Promise<MediaState>;
  mediaControl(
    action: "play" | "pause" | "toggle" | "next" | "prev" | "shuffle" | "repeat"
  ): Promise<void>;
  mediaSeek(positionSec: number): Promise<void>;
  setMediaAppVolume(volume: number, muted?: boolean): Promise<void>;
  focusMediaApp(): Promise<void>;
  selectMediaSession?(sessionId: string): Promise<void>;
  setLyricsOffset?(offsetMs: number): Promise<void>;
  retryLyrics?(): Promise<void>;

  getAudioState(): Promise<AudioState>;
  setMasterVolume(volume: number, muted?: boolean): Promise<void>;
  setInputVolume(volume: number, muted?: boolean): Promise<void>;
  setAppVolume(sessionId: string, volume: number, muted?: boolean): Promise<void>;
  setOutputDevice(deviceId: string): Promise<void>;

  listNotes(): Promise<NoteItem[]>;
  upsertNote(note: NoteUpsert): Promise<NoteItem>;
  deleteNote(id: string): Promise<void>;

  listNotifications(): Promise<InboxNotification[]>;
  dismissNotification(id: string): Promise<void>;
  clearNotifications(): Promise<void>;
  openNotificationApp(id: string): Promise<void>;
  triggerTestNotification?(notification?: Partial<InboxNotification>): Promise<void>;

  listClipboard(): Promise<{ items: ClipboardItem[]; paused: boolean }>;
  copyClipboardItem(id: string): Promise<void>;
  updateClipboardItem(id: string, text: string): Promise<ClipboardItem>;
  getClipboardFullImage?(id: string): Promise<string | null>;
  saveClipboardImageAs?(id: string): Promise<string | null>;
  togglePinClipboard(id: string): Promise<void>;
  deleteClipboardItem(id: string): Promise<void>;
  clearClipboard(keepPinned: boolean): Promise<void>;
  setClipboardPaused(paused: boolean): Promise<void>;

  listPinnedFiles(): Promise<PinnedFile[]>;
  pickFiles?(): Promise<PinnedFile[]>;
  addPinnedFiles(paths: string[]): Promise<PinnedFile[]>;
  removePinnedFiles(ids: string[]): Promise<void>;
  openPinnedFile(id: string): Promise<void>;
  revealPinnedFile?(id: string): Promise<void>;
  getPinnedFileFullImage?(id: string): Promise<string | null>;
  copyPinnedFiles(ids: string[]): Promise<void>;
  clearPinnedFiles?(): Promise<void>;
  startNativeFileDrag?(ids: string[]): Promise<void>;

  openPreviewWindow?(request: PreviewRequest): Promise<void>;

  getCodingAgentsState(): Promise<CodingAgentsState>;
  respondToAgentPrompt(promptId: string, answer: AgentPromptResponse): Promise<void>;
  focusAgentWindow(sessionId: string): Promise<void>;

  getPrivacyDots(): Promise<PrivacyDotsState>;

  getQuickControlsState(): Promise<QuickControlsState>;
  setKeepAwake(
    active: boolean,
    durationMinutes?: number | null
  ): Promise<QuickControlsState>;
  setBrightness(level: number): Promise<QuickControlsState>;
  setRadioEnabled(
    kind: "wifi" | "bluetooth",
    enabled: boolean
  ): Promise<QuickControlsState>;
  runSystemAction(action: "lock" | "sleep" | "snip"): Promise<void>;
  startColorEyedropper(): Promise<void>;
  cancelColorEyedropper(): Promise<void>;

  getWeatherState(forceRefresh?: boolean): Promise<WeatherState>;
  searchWeatherCities(query: string): Promise<WeatherCityResult[]>;
  detectWeatherCity(): Promise<WeatherCityResult | null>;
  setWeatherLocation(city: WeatherCityResult): Promise<WeatherState>;

  getSystemVitals(): Promise<SystemVitalsState>;
  setVitalsPolling?(active: boolean): Promise<void>;
  terminateProcess(pid: number): Promise<void>;

  triggerLiveHud?(event: LiveHudEvent): Promise<void>;

  subscribe(listener: (event: IslandEvent) => void): () => void;
}
