export const ALL_WIDGET_IDS = [
  "clock",
  "now-playing",
  "focus-timer",
  "notes",
  "inbox",
  "clipboard",
  "volume-mixer",
  "controls",
  "weather",
  "vitals",
  "coding-agents",
  "files",
] as const;

export type WidgetId = (typeof ALL_WIDGET_IDS)[number];

export type IslandShape = "notch" | "floating";
export type IslandEdge = "top" | "bottom" | "left" | "right";
export type IslandSize = "standard" | "wide" | "tall";

export type IdlePillSlotKind =
  | "none"
  | "clock"
  | "date"
  | "weather"
  | "battery"
  | "files"
  | "inbox"
  | "vitals";

export type ClockTimeFormat = "auto" | "12h" | "24h";

export interface IdlePillSettings {
  enabled: boolean;
  leftSlot: IdlePillSlotKind;
  rightSlot: IdlePillSlotKind;
  timeFormat: ClockTimeFormat;
}

export interface GlobalHotkeySettings {
  enabled: boolean;
  shortcut: string;
}

export interface HotkeyStatus {
  enabled: boolean;
  shortcut: string;
  registered: boolean;
  error: string | null;
}

export type UpdateCheckStatus = "up-to-date" | "update-available" | "error";

export interface UpdateCheckResult {
  status: UpdateCheckStatus;
  currentVersion: string;
  latestVersion: string | null;
  releaseUrl: string | null;
  releaseNotes: string | null;
  error: string | null;
}

export interface UpdateInstallProgress {
  stage: "checking" | "downloading" | "installing" | "error";
  downloaded: number;
  total: number | null;
  percent: number | null;
  message: string | null;
}

export interface WorldClockCity {
  id: string;
  label: string;
  timeZone: string;
}

export interface FocusSettings {
  workMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  workSessions: number;
  zenMinutes: number;
  zenNoise: "off" | "white" | "pink" | "brown";
  zenDimScreen: boolean;
  zenDimOpacity: number;
  zenTintColor: string;
  timerMinutes: number;
  chimeEnabled: boolean;
}

export interface LiveHudSettings {
  power: boolean;
  bluetooth: boolean;
  lockKeys: boolean;
  brightness: boolean;
}

export interface WeatherSettings {
  city: string;
  admin1: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
  unit: "c" | "f";
  showInClosedPill: boolean;
}

export interface NaphIsleSettings {
  shape: IslandShape;
  edge: IslandEdge;
  size: IslandSize;
  monitorId: string | null;
  backgroundColor: string;
  foregroundColor: string;
  recentColors: string[];
  enabledWidgets: WidgetId[];
  widgetOrder: WidgetId[];
  showClockWhenClosed: boolean;
  hideOnFullscreen: boolean;
  hideOnMaximized: boolean;
  hoverToReveal: boolean;
  peekOnEventsWhileHidden: boolean;
  autoHideDelayMs: number;
  startWithWindows: boolean;
  showPrivacyDots: boolean;
  ignoredPrivacyApps: string[];
  worldCities: WorldClockCity[];
  focus: FocusSettings;
  enableClaudeUsageCheck: boolean;
  liveHuds: LiveHudSettings;
  weather: WeatherSettings;
  idlePill: IdlePillSettings;
  globalHotkey: GlobalHotkeySettings;
  hasCompletedFirstLaunch: boolean;
}

export interface LyricLine {
  timeMs: number;
  text: string;
}

export interface MediaSessionSummary {
  id: string;
  sourceKey: string;
  sourceLabel: string;
  sourceIconUrl: string | null;
  title: string;
  artist: string;
  isPlaying: boolean;
}

export interface MediaState {
  hasSession: boolean;
  title: string;
  artist: string;
  album: string;
  sourceApp: string;
  sourceKey?: string;
  sourceLabel?: string;
  sourceIconUrl?: string | null;
  activeSessionId?: string;
  sessions?: MediaSessionSummary[];
  artworkUrl: string | null;
  isPlaying: boolean;
  isLive: boolean;
  positionSec: number;
  durationSec: number;
  shuffle: boolean;
  repeat: "off" | "all" | "one";
  canShuffle?: boolean;
  canRepeat?: boolean;
  canNext?: boolean;
  canPrev?: boolean;
  canSeek?: boolean;
  appVolume: number;
  appMuted: boolean;
  lyrics?: LyricLine[];
  lyricsSynced?: boolean;
  lyricsOffsetMs?: number;
  lyricsStatus?: "idle" | "loading" | "ready" | "unavailable" | "error";
  lyricsSource?: string | null;
}

export interface AudioDevice {
  id: string;
  name: string;
  isDefault: boolean;
  kind: "output" | "input";
}

export interface AudioAppSession {
  id: string;
  name: string;
  processName: string;
  iconKey: string;
  iconDataUrl: string | null;
  volume: number;
  muted: boolean;
  peak: number;
}

export interface AudioState {
  masterVolume: number;
  masterMuted: boolean;
  inputVolume: number;
  inputMuted: boolean;
  activeDeviceId: string;
  devices: AudioDevice[];
  sessions: AudioAppSession[];
}

export interface NoteItem {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface NoteUpsert {
  id?: string;
  title: string;
  body: string;
  pinned?: boolean;
}

export interface InboxNotification {
  id: string;
  appName: string;
  appKey: string;
  title: string;
  body: string;
  timestamp: number;
  read: boolean;
  iconDataUrl?: string | null;
}

export type ClipboardKind = "text" | "link" | "image" | "file";

export interface ClipboardItem {
  id: string;
  kind: ClipboardKind;
  text: string;
  previewUrl: string | null;
  imagePath?: string | null;
  fileName: string | null;
  pinned: boolean;
  timestamp: number;
}

export type PreviewRequest =
  | {
      kind: "clipboard-image";
      itemId: string;
      title: string;
      imageUrl?: string | null;
    }
  | {
      kind: "clipboard-text";
      itemId: string;
      text: string;
    }
  | {
      kind: "note";
      noteId: string;
    }
  | {
      kind: "file-image";
      fileId: string;
      title: string;
      path: string;
      imageUrl?: string | null;
    };

export interface PinnedFile {
  id: string;
  path: string;
  name: string;
  extension: string;
  sizeBytes: number;
  isImage: boolean;
  thumbnailUrl: string | null;
  addedAt: number;
}

export type AgentProvider = "claude-code" | "codex" | "copilot" | "cursor";
export type AgentSessionStatus = "working" | "needs-input" | "finished" | "idle";

export interface AgentPromptOption {
  id: string;
  label: string;
  description: string;
}

export interface AgentPrompt {
  id: string;
  sessionId: string;
  provider: AgentProvider;
  providerLabel: string;
  title: string;
  question: string;
  kind: "question" | "permission" | "plan";
  options: AgentPromptOption[];
  allowCustomAnswer: boolean;
}

export interface AgentSession {
  id: string;
  provider: AgentProvider;
  providerLabel: string;
  workspace: string;
  branch: string;
  model: string;
  status: AgentSessionStatus;
  summary: string;
  startedAt: number;
  contextPercent: number;
  todosDone: number;
  todosTotal: number;
}

export interface AgentUsageQuota {
  provider: "claude" | "codex";
  label: string;
  usedPercent: number;
  resetLabel: string;
}

export interface CodingAgentsState {
  activePrompt: AgentPrompt | null;
  sessions: AgentSession[];
  usage: AgentUsageQuota[];
  bridgePort: number | null;
}

export interface AgentPromptResponse {
  optionId: string;
  customText?: string;
}

export interface PrivacyDotsState {
  micActive: boolean;
  micApps: string[];
  camActive: boolean;
  camApps: string[];
}

export interface MonitorInfo {
  id: string;
  name: string;
  width: number;
  height: number;
  isPrimary: boolean;
}

export interface VolumeHudEvent {
  volume: number;
  muted: boolean;
  timestamp: number;
}

export type LiveHudEvent =
  | {
      kind: "volume";
      volume: number;
      muted: boolean;
      timestamp: number;
    }
  | {
      kind: "brightness";
      level: number;
      timestamp: number;
    }
  | {
      kind: "power";
      percent: number;
      charging: boolean;
      pluggedIn: boolean;
      lowBattery: boolean;
      label: string;
      timestamp: number;
    }
  | {
      kind: "bluetooth";
      deviceName: string;
      connected: boolean;
      batteryPercent: number | null;
      timestamp: number;
    }
  | {
      kind: "lock-key";
      key: "caps" | "num";
      enabled: boolean;
      timestamp: number;
    }
  | {
      kind: "color-picked";
      hex: string;
      rgb: string;
      timestamp: number;
    }
  | {
      kind: "focus-complete";
      label: string;
      detail: string;
      timestamp: number;
    }
  | {
      kind: "privacy";
      device: "mic" | "cam" | "both";
      appName: string;
      timestamp: number;
    };

export type IslandHideMode = "visible" | "maximized" | "fullscreen";

export interface AutoHideState {
  mode: IslandHideMode;
  focusAssistQuiet: boolean;
}

export interface FileDragOverlayEvent {
  active: boolean;
  count: number;
}

export interface QuickControlsState {
  keepAwakeActive: boolean;
  keepAwakeUntilMs: number | null;
  keepAwakeDurationMin: number | null;
  brightnessSupported: boolean;
  brightness: number;
  wifiSupported: boolean;
  wifiEnabled: boolean;
  bluetoothSupported: boolean;
  bluetoothEnabled: boolean;
  micMuted: boolean;
  eyedropperActive: boolean;
  eyedropperHex: string | null;
  lastPickedHex: string | null;
}

export interface WeatherHourPoint {
  timeLabel: string;
  tempC: number;
  weatherCode: number;
  isDay: boolean;
}

export interface WeatherCityResult {
  name: string;
  admin1: string;
  country: string;
  latitude: number;
  longitude: number;
}

export interface WeatherState {
  status: "unconfigured" | "loading" | "ready" | "error";
  city: string;
  region: string;
  tempC: number;
  feelsLikeC: number;
  highC: number;
  lowC: number;
  humidity: number;
  windKmh: number;
  weatherCode: number;
  conditionLabel: string;
  isDay: boolean;
  hourly: WeatherHourPoint[];
  updatedAt: number | null;
  errorMessage: string | null;
}

export interface VitalsProcess {
  pid: number;
  name: string;
  cpuPercent: number;
  memoryMb: number;
  iconDataUrl: string | null;
  canTerminate: boolean;
}

export interface SystemVitalsState {
  cpuPercent: number;
  ramUsedGb: number;
  ramTotalGb: number;
  ramPercent: number;
  netDownKbps: number;
  netUpKbps: number;
  batteryPresent: boolean;
  batteryPercent: number | null;
  batteryCharging: boolean;
  cpuHistory: number[];
  ramHistory: number[];
  netHistory: number[];
  topProcesses: VitalsProcess[];
  timestamp: number;
}

export interface FocusTimerState {
  mode: "pomodoro" | "zen" | "timer" | "stopwatch";
  phase: "work" | "short-break" | "long-break";
  running: boolean;
  remainingMs: number;
  elapsedMs: number;
  completedSessions: number;
  laps: number[];
}

export type IslandEvent =
  | { type: "settings"; payload: NaphIsleSettings }
  | { type: "media"; payload: MediaState }
  | { type: "audio"; payload: AudioState }
  | { type: "notes"; payload: NoteItem[] }
  | { type: "notifications"; payload: InboxNotification[] }
  | { type: "notification-banner"; payload: InboxNotification }
  | { type: "clipboard"; payload: { items: ClipboardItem[]; paused: boolean } }
  | { type: "files"; payload: PinnedFile[] }
  | { type: "agents"; payload: CodingAgentsState }
  | { type: "privacy"; payload: PrivacyDotsState }
  | { type: "volume-hud"; payload: VolumeHudEvent }
  | { type: "live-hud"; payload: LiveHudEvent }
  | { type: "quick-controls"; payload: QuickControlsState }
  | { type: "weather"; payload: WeatherState }
  | { type: "vitals"; payload: SystemVitalsState }
  | { type: "hide-state"; payload: AutoHideState }
  | { type: "file-drag"; payload: FileDragOverlayEvent }
  | { type: "fullscreen-hidden"; payload: boolean }
  | { type: "toggle-expand-hotkey" }
  | { type: "hotkey-status"; payload: HotkeyStatus }
  | { type: "update-progress"; payload: UpdateInstallProgress }
  | { type: "settings-section"; payload: string };
