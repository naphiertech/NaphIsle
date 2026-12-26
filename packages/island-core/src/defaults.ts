import {
  ALL_WIDGET_IDS,
  type AudioState,
  type ClipboardItem,
  type CodingAgentsState,
  type IdlePillSlotKind,
  type InboxNotification,
  type MediaState,
  type NaphIsleSettings,
  type NoteItem,
  type PinnedFile,
  type QuickControlsState,
  type SystemVitalsState,
  type WeatherState,
  type WidgetId,
} from "./types";

export const IDLE_SLOT_OPTIONS: {
  id: IdlePillSlotKind;
  label: string;
  hint: string;
}[] = [
  { id: "none", label: "None", hint: "Leave slot blank" },
  { id: "clock", label: "Clock", hint: "Compact local time" },
  { id: "date", label: "Date", hint: "Short weekday & day (e.g. Fri 25)" },
  { id: "weather", label: "Weather", hint: "Live icon & temperature once city is set" },
  { id: "battery", label: "Battery", hint: "Charge % (auto-hidden on desktop PCs)" },
  { id: "files", label: "Pinned Files", hint: "Badge count when files are held on shelf" },
  { id: "inbox", label: "Unread Inbox", hint: "Badge count when notifications are unread" },
  { id: "vitals", label: "CPU / RAM (live)", hint: "Lightweight 2.5s telemetry only while selected" },
];

export const WIDGET_META: Record<
  WidgetId,
  { label: string; badge?: string; description: string }
> = {
  clock: {
    label: "Clock",
    description: "Local time and saved world-clock cities.",
  },
  "now-playing": {
    label: "Now Playing",
    description: "Live media controls, scrubbing, and app volume.",
  },
  "focus-timer": {
    label: "Focus Timer",
    description: "Pomodoro, Zen mode with ambient noise, Timer, and Stopwatch.",
  },
  notes: {
    label: "Notes",
    description: "Auto-saving local scratchpad with checklists and pinning.",
  },
  inbox: {
    label: "Inbox",
    description: "Windows notifications grouped by app with live island peeks.",
  },
  clipboard: {
    label: "Clipboard",
    description: "Local history for text, links, images, and files.",
  },
  "volume-mixer": {
    label: "Volume Mixer",
    description: "Master rotary dial and per-app Windows audio sliders.",
  },
  controls: {
    label: "Quick Controls",
    description: "Keep-Awake, display brightness, Wi-Fi/Bluetooth, lock, snip, and color eyedropper.",
  },
  weather: {
    label: "Weather",
    description: "Keyless local forecast, 5-hour strip, and optional closed-pill temperature.",
  },
  vitals: {
    label: "System Vitals",
    description: "Live CPU, RAM, network sparklines, battery status, and top processes.",
  },
  "coding-agents": {
    label: "Coding agents",
    badge: "for devs",
    description: "Claude Code, Codex, Copilot, and Cursor sessions & live prompts.",
  },
  files: {
    label: "Files",
    description: "Drop files onto the island to keep them within reach.",
  },
};

export const DEFAULT_SETTINGS: NaphIsleSettings = {
  shape: "notch",
  edge: "top",
  size: "standard",
  monitorId: null,
  backgroundColor: "#0a0a0a",
  foregroundColor: "#f5f5f5",
  recentColors: [
    "#0a0a0a",
    "#121318",
    "#141923",
    "#18121e",
    "#111c17",
    "#1f1612",
    "#1c1c1e",
    "#050505",
  ],
  enabledWidgets: [...ALL_WIDGET_IDS],
  widgetOrder: [...ALL_WIDGET_IDS],
  showClockWhenClosed: false,
  hideOnFullscreen: true,
  hideOnMaximized: true,
  hoverToReveal: true,
  peekOnEventsWhileHidden: true,
  autoHideDelayMs: 1400,
  startWithWindows: false,
  showPrivacyDots: true,
  ignoredPrivacyApps: [],
  worldCities: [
    { id: "local", label: "Local", timeZone: "" },
    { id: "london", label: "London", timeZone: "Europe/London" },
    { id: "new-york", label: "New York", timeZone: "America/New_York" },
    { id: "tokyo", label: "Tokyo", timeZone: "Asia/Tokyo" },
  ],
  focus: {
    workMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    workSessions: 4,
    zenMinutes: 25,
    zenNoise: "off",
    zenDimScreen: true,
    zenDimOpacity: 0.45,
    zenTintColor: "#090b10",
    timerMinutes: 5,
    chimeEnabled: true,
  },
  enableClaudeUsageCheck: false,
  liveHuds: {
    power: true,
    bluetooth: true,
    lockKeys: true,
    brightness: true,
  },
  weather: {
    city: "",
    admin1: "",
    country: "",
    latitude: null,
    longitude: null,
    unit: "c",
    showInClosedPill: true,
  },
  idlePill: {
    enabled: true,
    leftSlot: "clock",
    rightSlot: "weather",
    timeFormat: "auto",
  },
  globalHotkey: {
    enabled: true,
    shortcut: "Alt+Shift+N",
  },
  hasCompletedFirstLaunch: true,
};

export function createDemoMediaState(): MediaState {
  return {
    hasSession: true,
    title: "Good Vibe Background Music",
    artist: "NaphIsle Studio Sessions",
    album: "Liquid Horizon",
    sourceApp: "Spotify",
    sourceKey: "spotify",
    sourceLabel: "Spotify",
    sourceIconUrl: null,
    artworkUrl: null,
    isPlaying: false,
    isLive: false,
    positionSec: 0,
    durationSec: 150,
    shuffle: false,
    repeat: "off",
    canShuffle: true,
    canRepeat: true,
    canNext: true,
    canPrev: true,
    canSeek: true,
    appVolume: 78,
    appMuted: false,
    lyricsSynced: true,
    lyricsOffsetMs: 0,
    lyricsStatus: "ready",
    lyricsSource: "LRCLIB",
    lyrics: [
      { timeMs: 0, text: "Soft neon glow across the midnight glass" },
      { timeMs: 4000, text: "Quiet rhythm floating at the top of the screen" },
      { timeMs: 8500, text: "Every moment settles in a liquid stream" },
      { timeMs: 13500, text: "Stay in the flow, let the static pass" },
      { timeMs: 19000, text: "Warm keys drifting through the late-night air" },
      { timeMs: 25000, text: "Nothing in the way when you need clear space" },
    ],
  };
}

export function createDemoAudioState(): AudioState {
  return {
    masterVolume: 72,
    masterMuted: false,
    inputVolume: 85,
    inputMuted: false,
    activeDeviceId: "speakers-default",
    devices: [
      { id: "speakers-default", name: "Speakers", isDefault: true, kind: "output" },
      { id: "headphones-usb", name: "Studio Headphones", isDefault: false, kind: "output" },
      { id: "monitor-hdmi", name: "Display Audio", isDefault: false, kind: "output" },
    ],
    sessions: [
      {
        id: "system",
        name: "System sounds",
        processName: "System",
        iconKey: "system",
        iconDataUrl: null,
        volume: 64,
        muted: false,
        peak: 0.14,
      },
      {
        id: "spotify",
        name: "Spotify",
        processName: "Spotify.exe",
        iconKey: "spotify",
        iconDataUrl: null,
        volume: 78,
        muted: false,
        peak: 0.56,
      },
      {
        id: "chrome",
        name: "Chrome",
        processName: "chrome.exe",
        iconKey: "chrome",
        iconDataUrl: null,
        volume: 62,
        muted: false,
        peak: 0.25,
      },
      {
        id: "discord",
        name: "Discord",
        processName: "Discord.exe",
        iconKey: "discord",
        iconDataUrl: null,
        volume: 82,
        muted: false,
        peak: 0.38,
      },
      {
        id: "steam",
        name: "Steam",
        processName: "steam.exe",
        iconKey: "steam",
        iconDataUrl: null,
        volume: 55,
        muted: false,
        peak: 0.08,
      },
    ],
  };
}

export function createDemoNotes(): NoteItem[] {
  const now = Date.now();
  return [
    {
      id: "note-groceries",
      title: "Groceries",
      body: "- [x] Oat milk\n- [ ] Coffee beans\n- [ ] Basil\n- [ ] Sourdough bread",
      pinned: true,
      createdAt: now - 20 * 60_000,
      updatedAt: now - 20 * 60_000,
    },
    {
      id: "note-talk",
      title: "Talk ideas",
      body: "Why the island stays empty when nothing's on\nSprings, not curves",
      pinned: false,
      createdAt: now - 2 * 3_600_000,
      updatedAt: now - 2 * 3_600_000,
    },
    {
      id: "note-wifi",
      title: "Studio Wi-Fi",
      body: "Network: Lantern-5G\nPassword is on the fridge",
      pinned: false,
      createdAt: now - 24 * 3_600_000,
      updatedAt: now - 24 * 3_600_000,
    },
  ];
}

export function createDemoNotifications(): InboxNotification[] {
  const now = Date.now();
  return [
    {
      id: "notif-1",
      appName: "Phone Link",
      appKey: "phone-link",
      title: "Ana",
      body: "Lunch at 12:30?",
      timestamp: now - 12 * 60_000,
      read: false,
    },
    {
      id: "notif-2",
      appName: "Outlook",
      appKey: "outlook",
      title: "Weekly report",
      body: "Your numbers for this week are in",
      timestamp: now - 50 * 60_000,
      read: true,
    },
    {
      id: "notif-3",
      appName: "Microsoft Teams",
      appKey: "teams",
      title: "Priya Sharma",
      body: "Can you review the deck before 3?",
      timestamp: now - 60 * 60_000,
      read: true,
    },
    {
      id: "notif-4",
      appName: "Google Chrome",
      appKey: "chrome",
      title: "Download complete",
      body: "naphisle-setup.exe",
      timestamp: now - 3 * 3_600_000,
      read: true,
    },
  ];
}

export function createDemoClipboard(): ClipboardItem[] {
  const now = Date.now();
  return [
    {
      id: "clip-1",
      kind: "link",
      text: "https://naphisle.dev",
      previewUrl: null,
      fileName: null,
      pinned: true,
      timestamp: now - 2 * 60_000,
    },
    {
      id: "clip-2",
      kind: "image",
      text: "Wallpaper concept",
      previewUrl:
        "linear-gradient(135deg, #27374d 0%, #526d82 48%, #9db2bf 100%)",
      fileName: "studio-shot.png",
      pinned: false,
      timestamp: now - 28 * 60_000,
    },
    {
      id: "clip-3",
      kind: "image",
      text: "Ambient desk render",
      previewUrl:
        "linear-gradient(135deg, #1b2430 0%, #51557e 52%, #d6d5a8 100%)",
      fileName: "desk-render.png",
      pinned: false,
      timestamp: now - 45 * 60_000,
    },
    {
      id: "clip-4",
      kind: "text",
      text: "Meet in the lobby at 3. I'll bring the slides and the printouts.",
      previewUrl: null,
      fileName: null,
      pinned: false,
      timestamp: now - 60 * 60_000,
    },
    {
      id: "clip-5",
      kind: "file",
      text: "C:\\Users\\Naphier\\Documents\\Quarterly plan.pdf",
      previewUrl: null,
      fileName: "Quarterly plan.pdf",
      pinned: false,
      timestamp: now - 3 * 3_600_000,
    },
  ];
}

export function createDemoPinnedFiles(): PinnedFile[] {
  const now = Date.now();
  return [
    {
      id: "file-1",
      path: "C:\\Users\\Naphier\\Desktop\\NaphIsle-Pitch.pdf",
      name: "NaphIsle-Pitch.pdf",
      extension: "pdf",
      sizeBytes: 2_480_120,
      isImage: false,
      thumbnailUrl: null,
      addedAt: now - 15 * 60_000,
    },
    {
      id: "file-2",
      path: "C:\\Users\\Naphier\\Pictures\\island-hero.png",
      name: "island-hero.png",
      extension: "png",
      sizeBytes: 1_190_400,
      isImage: true,
      thumbnailUrl:
        "linear-gradient(135deg, #0f172a 0%, #334155 50%, #6ea8fe 100%)",
      addedAt: now - 42 * 60_000,
    },
    {
      id: "file-3",
      path: "C:\\Users\\Naphier\\Documents\\release-notes.md",
      name: "release-notes.md",
      extension: "md",
      sizeBytes: 8_420,
      isImage: false,
      thumbnailUrl: null,
      addedAt: now - 2 * 3_600_000,
    },
  ];
}

export function createDemoCodingAgents(): CodingAgentsState {
  const now = Date.now();
  return {
    bridgePort: 49281,
    activePrompt: {
      id: "prompt-theme-1",
      sessionId: "sess-claude-1",
      provider: "claude-code",
      providerLabel: "Claude Code",
      title: "Claude Code has a question",
      question: "Which theme should the settings page start with?",
      kind: "question",
      allowCustomAnswer: true,
      options: [
        {
          id: "follow-windows",
          label: "Follow Windows",
          description:
            "Light or dark, whichever Windows is set to, and it changes when Windows does",
        },
        {
          id: "always-dark",
          label: "Always dark",
          description:
            "Matches the rest of the app, and is easier on the eyes at night",
        },
        {
          id: "always-light",
          label: "Always light",
          description: "Easier to read in daylight and on a bright screen",
        },
      ],
    },
    sessions: [
      {
        id: "sess-claude-1",
        provider: "claude-code",
        providerLabel: "Claude Code",
        workspace: "naphisle-web",
        branch: "feat/liquid-notch",
        model: "claude-sonnet-4",
        status: "needs-input",
        summary: "Waiting for theme preference before wiring settings.",
        startedAt: now - 4 * 60_000,
        contextPercent: 42,
        todosDone: 4,
        todosTotal: 6,
      },
      {
        id: "sess-codex-1",
        provider: "codex",
        providerLabel: "OpenAI Codex",
        workspace: "naphisle-desktop",
        branch: "main",
        model: "codex-1",
        status: "working",
        summary: "Refining WASAPI per-app session callbacks in audio.rs",
        startedAt: now - 9 * 60_000,
        contextPercent: 28,
        todosDone: 3,
        todosTotal: 4,
      },
      {
        id: "sess-cursor-1",
        provider: "cursor",
        providerLabel: "Cursor",
        workspace: "island-ui",
        branch: "chore/tokens",
        model: "composer-fast",
        status: "finished",
        summary: "Verified reduced-motion guards across 9 widgets.",
        startedAt: now - 22 * 60_000,
        contextPercent: 18,
        todosDone: 5,
        todosTotal: 5,
      },
    ],
    usage: [
      {
        provider: "claude",
        label: "Claude 5-hour window",
        usedPercent: 34,
        resetLabel: "Resets in 2h 18m",
      },
      {
        provider: "codex",
        label: "Codex weekly quota",
        usedPercent: 19,
        resetLabel: "Resets in 4d 6h",
      },
    ],
  };
}

export function createDemoQuickControls(): QuickControlsState {
  return {
    keepAwakeActive: false,
    keepAwakeUntilMs: null,
    keepAwakeDurationMin: null,
    brightnessSupported: true,
    brightness: 78,
    wifiSupported: true,
    wifiEnabled: true,
    bluetoothSupported: true,
    bluetoothEnabled: true,
    micMuted: false,
    eyedropperActive: false,
    eyedropperHex: null,
    lastPickedHex: "#6EA8FE",
  };
}

export function createDemoWeatherState(): WeatherState {
  return {
    status: "ready",
    city: "San Francisco",
    region: "California, US",
    tempC: 17,
    feelsLikeC: 16,
    highC: 19,
    lowC: 12,
    humidity: 64,
    windKmh: 14,
    weatherCode: 2,
    conditionLabel: "Partly cloudy",
    isDay: true,
    hourly: [
      { timeLabel: "Now", tempC: 17, weatherCode: 2, isDay: true },
      { timeLabel: "2 PM", tempC: 18, weatherCode: 1, isDay: true },
      { timeLabel: "3 PM", tempC: 19, weatherCode: 0, isDay: true },
      { timeLabel: "4 PM", tempC: 18, weatherCode: 2, isDay: true },
      { timeLabel: "5 PM", tempC: 16, weatherCode: 3, isDay: true },
    ],
    updatedAt: Date.now(),
    errorMessage: null,
  };
}

export function createDemoSystemVitals(): SystemVitalsState {
  return {
    cpuPercent: 24,
    ramUsedGb: 11.4,
    ramTotalGb: 32.0,
    ramPercent: 36,
    netDownKbps: 1420,
    netUpKbps: 185,
    batteryPresent: true,
    batteryPercent: 84,
    batteryCharging: true,
    cpuHistory: [18, 22, 20, 26, 31, 28, 23, 19, 24, 29, 25, 22, 27, 24, 21, 26, 23, 24],
    ramHistory: [34, 34, 35, 35, 35, 36, 36, 36, 35, 35, 36, 36, 36, 36, 36, 36, 36, 36],
    netHistory: [320, 480, 1100, 920, 640, 1580, 1210, 740, 880, 1340, 1605, 1120, 940, 1410, 1280, 1720, 1510, 1605],
    topProcesses: [
      {
        pid: 4120,
        name: "Code.exe",
        cpuPercent: 9.4,
        memoryMb: 1480,
        iconDataUrl: null,
        canTerminate: true,
      },
      {
        pid: 8824,
        name: "chrome.exe",
        cpuPercent: 6.2,
        memoryMb: 2140,
        iconDataUrl: null,
        canTerminate: true,
      },
      {
        pid: 12084,
        name: "Spotify.exe",
        cpuPercent: 2.1,
        memoryMb: 420,
        iconDataUrl: null,
        canTerminate: true,
      },
    ],
    timestamp: Date.now(),
  };
}
