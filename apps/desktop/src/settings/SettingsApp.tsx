import React, { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { AnimatePresence, motion } from "framer-motion";
import {
  AddIcon as Plus,
  AlarmIcon as Alarm,
  ArrowDownIcon as ArrowDown,
  ArrowUpIcon as ArrowUp,
  BatteryChargeIcon as BatteryCharging,
  BatteryFullIcon as BatteryFull,
  CheckIcon as Check,
  CheckSquareIcon as CheckSquare,
  CloseIcon as X,
  CloudIcon as Cloud,
  CopyIcon as Copy,
  CpuIcon as Cpu,
  FolderOpenIcon as FolderOpen,
  InboxIcon as Inbox,
  KeyboardIcon as Keyboard,
  LockKeyholeIcon as Lock,
  MagnifierIcon as Search,
  MapPointIcon as MapPin,
  MonitorSmartphoneIcon as MonitorSmartphone,
  RestartIcon as RotateCcw,
  SquareArrowRightUpIcon as ExternalLink,
  SunIcon as Sun,
  TrashBinTrashIcon as Trash2,
} from "@solar-icons/react/bold-duotone";
import {
  DEFAULT_SETTINGS,
  IDLE_SLOT_OPTIONS,
  WIDGET_META,
  type ClockTimeFormat,
  type HotkeyStatus,
  type IdlePillSlotKind,
  type IslandEdge,
  type IslandShape,
  type IslandSize,
  type MonitorInfo,
  type NaphIsleSettings,
  type SystemVitalsState,
  type UpdateCheckResult,
  type UpdateInstallProgress,
  type WeatherCityResult,
  type WeatherState,
  type WidgetId,
} from "@naphisle/island-core";
import {
  RAIL_CAPSULE_SPRING,
  SETTINGS_SECTION_VARIANTS,
  WeatherConditionIcon,
  computeIdlePillBounds,
  crispTransformTemplate,
  formatIdleClockLabel,
  formatIdleDateLabel,
  formatWeatherTemp,
  resolveIdlePillSlots,
  type ResolvedIdleSlot,
} from "@naphisle/island-ui";
import { TauriIslandAdapter } from "../tauri-adapter";

const GITHUB_REPO_URL = "https://github.com/naphiertech/NaphIsle";
const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases`;

function stripLeadingV(raw: string): string {
  return raw.trim().replace(/^v/i, "");
}

type SettingsSection =
  | "appearance"
  | "behavior"
  | "widgets"
  | "huds"
  | "clock"
  | "focus"
  | "agents"
  | "privacy";

const SECTIONS: {
  id: SettingsSection;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "appearance", label: "Appearance & Idle", Icon: MonitorSmartphone },
  { id: "behavior", label: "Behavior & Hotkey", Icon: Keyboard },
  { id: "widgets", label: "Widgets", Icon: CheckSquare },
  { id: "huds", label: "Live HUDs & Weather", Icon: Cloud },
  { id: "clock", label: "Clock", Icon: Sun },
  { id: "focus", label: "Focus Timer", Icon: Alarm },
  { id: "agents", label: "Coding Agents", Icon: Cpu },
  { id: "privacy", label: "Privacy & Data", Icon: Lock },
];

function ToggleSwitch({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-0.5">
      <div className="min-w-0">
        <div className="text-[13.5px] text-white/88">{label}</div>
        {hint && <div className="mt-0.5 text-[11.5px] text-white/45">{hint}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-[22px] w-[38px] shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
          checked
            ? "border-white/20 bg-white"
            : "border-white/12 bg-white/[0.08] hover:bg-white/[0.13]"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full transition-transform duration-150 ${
            checked
              ? "translate-x-[18px] bg-[#0a0a0a]"
              : "translate-x-[2px] bg-white/70"
          }`}
        />
      </button>
    </div>
  );
}

function normalizeRecordedShortcut(e: React.KeyboardEvent): string | null {
  const modifierKeys = new Set([
    "Control",
    "Shift",
    "Alt",
    "Meta",
    "OS",
    "CapsLock",
    "NumLock",
    "ScrollLock",
  ]);
  if (modifierKeys.has(e.key)) return null;

  const mods: string[] = [];
  if (e.ctrlKey) mods.push("Ctrl");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");
  if (e.metaKey) mods.push("Win");
  if (mods.length === 0) return null;

  let main = "";
  if (e.code.startsWith("Key") && e.code.length === 4) {
    main = e.code.slice(3).toUpperCase();
  } else if (e.code.startsWith("Digit") && e.code.length === 6) {
    main = e.code.slice(5);
  } else if (/^F([1-9]|1[0-9]|2[0-4])$/.test(e.code)) {
    main = e.code;
  } else {
    const codeMap: Record<string, string> = {
      Space: "Space",
      Tab: "Tab",
      Enter: "Enter",
      Backspace: "Backspace",
      Insert: "Insert",
      Delete: "Delete",
      Home: "Home",
      End: "End",
      PageUp: "PageUp",
      PageDown: "PageDown",
      ArrowUp: "Up",
      ArrowDown: "Down",
      ArrowLeft: "Left",
      ArrowRight: "Right",
      Backquote: "Backquote",
      Minus: "Minus",
      Equal: "Equal",
      BracketLeft: "BracketLeft",
      BracketRight: "BracketRight",
      Backslash: "Backslash",
      Semicolon: "Semicolon",
      Quote: "Quote",
      Comma: "Comma",
      Period: "Period",
      Slash: "Slash",
    };
    main = codeMap[e.code] ?? "";
  }

  if (!main) return null;
  return [...mods, main].join("+");
}

function IdlePillPreview({
  settings,
  weather,
  vitals,
  pinnedFilesCount,
  unreadInboxCount,
}: {
  settings: NaphIsleSettings;
  weather: WeatherState;
  vitals: SystemVitalsState;
  pinnedFilesCount: number;
  unreadInboxCount: number;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  // Use sample fallbacks in preview ONLY for conditional slots (battery/files/inbox/weather)
  // so users can immediately see how each slot looks when choosing it.
  const previewWeather =
    weather.status === "ready" && weather.city
      ? weather
      : {
          ...weather,
          status: "ready" as const,
          city: "Preview",
          tempC: 24,
          weatherCode: 2,
          isDay: true,
        };
  const previewVitals = {
    batteryPresent: true,
    batteryPercent: vitals.batteryPercent ?? 88,
    batteryCharging: vitals.batteryCharging,
    cpuPercent: vitals.timestamp > 0 ? vitals.cpuPercent : 14,
    ramUsedGb: vitals.ramUsedGb > 0 ? vitals.ramUsedGb : 8,
    timestamp: vitals.timestamp > 0 ? vitals.timestamp : 1,
  };
  const previewFiles = Math.max(1, pinnedFilesCount);
  const previewInbox = Math.max(1, unreadInboxCount);

  const hasRealWeather = weather.status === "ready" && Boolean(weather.city);
  const resolution = resolveIdlePillSlots({
    idlePill: settings.idlePill,
    weather:
      settings.idlePill.leftSlot === "clock" &&
      settings.idlePill.rightSlot === "weather" &&
      !hasRealWeather
        ? weather
        : previewWeather,
    weatherShowInClosedPill: settings.weather.showInClosedPill,
    vitals: previewVitals,
    pinnedFilesCount: previewFiles,
    unreadInboxCount: previewInbox,
  });

  const bounds = computeIdlePillBounds({
    shape: settings.shape,
    resolution,
    hasLeftIndicators: false,
    hasRightIndicators: false,
  });

  const renderSlot = (slot: ResolvedIdleSlot | null) => {
    if (!slot) return null;
    switch (slot.kind) {
      case "clock":
        return (
          <span className="text-[11px] font-medium text-white/90 tabular-nums">
            {formatIdleClockLabel(nowMs, settings.idlePill.timeFormat)}
          </span>
        );
      case "date":
        return (
          <span className="text-[10.5px] font-medium text-white/65">
            {formatIdleDateLabel(nowMs)}
          </span>
        );
      case "weather":
        return (
          <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-white/80 tabular-nums">
            <WeatherConditionIcon
              code={previewWeather.weatherCode}
              isDay={previewWeather.isDay}
              className="h-3 w-3"
            />
            {formatWeatherTemp(previewWeather.tempC, settings.weather.unit)}
          </span>
        );
      case "battery":
        return (
          <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#5dd879] tabular-nums">
            {previewVitals.batteryCharging ? (
              <BatteryCharging className="h-3 w-3" />
            ) : (
              <BatteryFull className="h-3 w-3" />
            )}
            {previewVitals.batteryPercent}%
          </span>
        );
      case "files":
        return (
          <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-white/80 tabular-nums">
            <FolderOpen className="h-3 w-3 text-[#6ea8fe]" />
            {previewFiles}
          </span>
        );
      case "inbox":
        return (
          <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-white/80 tabular-nums">
            <Inbox className="h-3 w-3 text-[#ffb340]" />
            {previewInbox}
          </span>
        );
      case "vitals":
        return (
          <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-white/78 tabular-nums">
            <Cpu className="h-3 w-3 text-white/55" />
            {previewVitals.cpuPercent}% · {Math.round(previewVitals.ramUsedGb)}G
          </span>
        );
    }
  };

  const isNotch = settings.shape === "notch";

  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[linear-gradient(180deg,#1a2740_0%,#121722_100%)] px-4 pb-6 pt-0">
      {/* Simulated top screen bezel */}
      <div className="mx-auto flex justify-center">
        <div
          className={`flex items-center transition-all duration-200 ${
            isNotch ? "mt-0" : "mt-3"
          }`}
        >
          {isNotch && (
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              aria-hidden="true"
              className="-mr-[1px] block shrink-0 self-start"
              style={{ transform: "scaleX(-1)" }}
            >
              <path
                d="M0 0 H16 C7.163 0 0 7.163 0 16 Z"
                fill={settings.backgroundColor}
              />
            </svg>
          )}
          <div
            className={`flex items-center px-3.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-all duration-200 ${
              resolution.layout === "single" ? "justify-center" : "justify-between"
            }`}
            style={{
              width: bounds.width,
              height: bounds.height,
              backgroundColor: settings.backgroundColor,
              borderRadius: isNotch ? "0 0 16px 16px" : "9999px",
            }}
          >
            {resolution.layout === "single" ? (
              renderSlot(resolution.left ?? resolution.right)
            ) : (
              <>
                <div className="flex items-center gap-1.5">{renderSlot(resolution.left)}</div>
                <div className="flex items-center gap-1.5">{renderSlot(resolution.right)}</div>
              </>
            )}
          </div>
          {isNotch && (
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              aria-hidden="true"
              className="-ml-[1px] block shrink-0 self-start"
            >
              <path
                d="M0 0 H16 C7.163 0 0 7.163 0 16 Z"
                fill={settings.backgroundColor}
              />
            </svg>
          )}
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between text-[11px] text-white/55">
        <span>Live idle pill preview</span>
        <span className="font-mono text-[10.5px] text-white/45">
          {bounds.width}×{bounds.height}px · {settings.shape}
        </span>
      </div>
    </div>
  );
}

function resolveInitialSection(): SettingsSection {
  if (typeof window !== "undefined") {
    const hash = window.location.hash.replace(/^#/, "");
    if (SECTIONS.some((s) => s.id === hash)) {
      return hash as SettingsSection;
    }
  }
  return "appearance";
}

export function SettingsApp() {
  const adapter = useMemo(() => new TauriIslandAdapter(), []);
  const [section, setSection] = useState<SettingsSection>(resolveInitialSection);
  const sectionDirRef = useRef<-1 | 1>(1);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const selectSection = (next: SettingsSection) => {
    if (next === section) return;
    const prevIdx = SECTIONS.findIndex((s) => s.id === section);
    const nextIdx = SECTIONS.findIndex((s) => s.id === next);
    sectionDirRef.current = nextIdx >= prevIdx ? 1 : -1;
    setSection(next);
    mainScrollRef.current?.scrollTo({ top: 0 });
  };
  const [settings, setSettings] = useState<NaphIsleSettings>(DEFAULT_SETTINGS);
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [weather, setWeather] = useState<WeatherState>({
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
  });
  const [vitals, setVitals] = useState<SystemVitalsState>({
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
  });
  const [pinnedFilesCount, setPinnedFilesCount] = useState(0);
  const [unreadInboxCount, setUnreadInboxCount] = useState(0);
  const [bridgePort, setBridgePort] = useState<number | null>(null);
  const [hotkeyStatus, setHotkeyStatus] = useState<HotkeyStatus>({
    enabled: true,
    shortcut: DEFAULT_SETTINGS.globalHotkey.shortcut,
    registered: false,
    error: null,
  });
  const [recordingHotkey, setRecordingHotkey] = useState(false);
  const [copiedHook, setCopiedHook] = useState(false);

  // Clock city form
  const [newCityLabel, setNewCityLabel] = useState("");
  const [newCityTz, setNewCityTz] = useState("Europe/Paris");

  // Weather city search inside Settings
  const [weatherQuery, setWeatherQuery] = useState("");
  const [weatherResults, setWeatherResults] = useState<WeatherCityResult[]>([]);
  const [weatherSearching, setWeatherSearching] = useState(false);
  const [weatherDetecting, setWeatherDetecting] = useState(false);

  // Ignored privacy apps
  const [newIgnoredApp, setNewIgnoredApp] = useState("");

  // App version & strictly manual on-demand update check + 1-click install
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateProgress, setUpdateProgress] =
    useState<UpdateInstallProgress | null>(null);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);

  // 2-step Reset to Defaults confirmation
  const [confirmReset, setConfirmReset] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  useEffect(() => {
    adapter.getSettings().then(setSettings).catch(() => {});
    adapter.listMonitors().then(setMonitors).catch(() => {});
    adapter.getWeatherState(false).then(setWeather).catch(() => {});
    adapter.listPinnedFiles().then((f) => setPinnedFilesCount(f.length)).catch(() => {});
    adapter
      .listNotifications()
      .then((n) => setUnreadInboxCount(n.filter((x) => !x.read).length))
      .catch(() => {});
    adapter
      .getCodingAgentsState()
      .then((a) => setBridgePort(a.bridgePort))
      .catch(() => {});
    adapter.getHotkeyStatus?.().then(setHotkeyStatus).catch(() => {});
    adapter
      .getAppVersion?.()
      .then((v) => {
        const clean = stripLeadingV(v);
        if (clean) setAppVersion(clean);
      })
      .catch(() => {});

    return adapter.subscribe((evt) => {
      if (evt.type === "settings") setSettings(evt.payload);
      if (evt.type === "weather") setWeather(evt.payload);
      if (evt.type === "vitals") setVitals(evt.payload);
      if (evt.type === "files") setPinnedFilesCount(evt.payload.length);
      if (evt.type === "notifications") {
        setUnreadInboxCount(evt.payload.filter((x) => !x.read).length);
      }
      if (evt.type === "agents") setBridgePort(evt.payload.bridgePort);
      if (evt.type === "hotkey-status") setHotkeyStatus(evt.payload);
      if (evt.type === "update-progress") {
        setUpdateProgress(evt.payload);
        if (evt.payload.stage === "error") {
          setInstallingUpdate(false);
        }
      }
      if (evt.type === "settings-section") {
        const target = evt.payload;
        if (SECTIONS.some((s) => s.id === target)) {
          setSection(target as SettingsSection);
          mainScrollRef.current?.scrollTo({ top: 0 });
        }
      }
    });
  }, [adapter]);

  const showNotice = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice((cur) => (cur === msg ? null : cur)), 2400);
  };

  const handleCheckForUpdates = async () => {
    if (checkingUpdates || installingUpdate || !adapter.checkForUpdates) return;
    setCheckingUpdates(true);
    setUpdateProgress(null);
    try {
      const res = await adapter.checkForUpdates();
      setUpdateResult(res);
      if (res.currentVersion) {
        const clean = stripLeadingV(res.currentVersion);
        if (clean) setAppVersion(clean);
      }
    } catch {
      setUpdateResult({
        status: "error",
        currentVersion: appVersion ?? "",
        latestVersion: null,
        releaseUrl: GITHUB_RELEASES_URL,
        releaseNotes: null,
        error: "Could not complete update check. Try again in a moment.",
      });
    } finally {
      setCheckingUpdates(false);
    }
  };

  const handleInstallUpdate = async () => {
    if (installingUpdate || !adapter.installUpdate) return;
    setInstallingUpdate(true);
    setUpdateProgress({
      stage: "checking",
      downloaded: 0,
      total: null,
      percent: null,
      message: "Preparing update...",
    });
    try {
      await adapter.installUpdate();
    } catch (err) {
      setInstallingUpdate(false);
      setUpdateProgress({
        stage: "error",
        downloaded: 0,
        total: null,
        percent: null,
        message:
          err instanceof Error
            ? err.message
            : typeof err === "string"
              ? err
              : "Could not install update automatically — use Download installer manually below.",
      });
    }
  };

  const patch = (partial: Partial<NaphIsleSettings>) => {
    setSettings((prev) => ({
      ...prev,
      ...partial,
      focus: partial.focus ? { ...prev.focus, ...partial.focus } : prev.focus,
      liveHuds: partial.liveHuds
        ? { ...prev.liveHuds, ...partial.liveHuds }
        : prev.liveHuds,
      weather: partial.weather
        ? { ...prev.weather, ...partial.weather }
        : prev.weather,
      idlePill: partial.idlePill
        ? { ...prev.idlePill, ...partial.idlePill }
        : prev.idlePill,
      globalHotkey: partial.globalHotkey
        ? { ...prev.globalHotkey, ...partial.globalHotkey }
        : prev.globalHotkey,
    }));
    adapter.updateSettings(partial).catch(() => {});
  };

  const toggleWidget = (wid: WidgetId) => {
    const enabled = new Set(settings.enabledWidgets);
    if (enabled.has(wid)) {
      if (enabled.size === 1) return;
      enabled.delete(wid);
    } else {
      enabled.add(wid);
    }
    patch({ enabledWidgets: Array.from(enabled) });
  };

  const moveWidget = (wid: WidgetId, dir: -1 | 1) => {
    const order = [...settings.widgetOrder];
    const idx = order.indexOf(wid);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= order.length) return;
    [order[idx], order[target]] = [order[target]!, order[idx]!];
    patch({ widgetOrder: order });
  };

  const handleWeatherSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = weatherQuery.trim();
    if (!q) return;
    setWeatherSearching(true);
    try {
      const results = await adapter.searchWeatherCities(q);
      setWeatherResults(results.slice(0, 5));
    } finally {
      setWeatherSearching(false);
    }
  };

  const handleWeatherDetect = async () => {
    setWeatherDetecting(true);
    try {
      const detected = await adapter.detectWeatherCity();
      if (detected) {
        const next = await adapter.setWeatherLocation(detected);
        setWeather(next);
        setWeatherResults([]);
        setWeatherQuery("");
        showNotice(`Weather set to ${detected.name}`);
      }
    } finally {
      setWeatherDetecting(false);
    }
  };

  const handlePickWeatherCity = async (city: WeatherCityResult) => {
    const next = await adapter.setWeatherLocation(city);
    setWeather(next);
    setWeatherResults([]);
    setWeatherQuery("");
    showNotice(`Weather set to ${city.name}`);
  };

  const claudeHookSnippet = JSON.stringify(
    {
      hooks: {
        Notification: [
          {
            matcher: "",
            hooks: [
              {
                type: "command",
                command: `curl -s -X POST http://127.0.0.1:${bridgePort ?? 49281}/hook/claude -H "Content-Type: application/json" -d @-`,
              },
            ],
          },
        ],
      },
    },
    null,
    2
  );

  const usesLiveVitalsSlot =
    settings.idlePill.enabled &&
    (settings.idlePill.leftSlot === "vitals" ||
      settings.idlePill.rightSlot === "vitals");

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#0e0e10] text-[#f5f5f5]">
      {/* Sidebar */}
      <aside className="flex w-56 shrink-0 flex-col border-r border-white/10 bg-[#0a0a0c] p-4">
        <div className="mb-5 flex items-center gap-2.5 px-2">
          <img
            src="/naphisle-logo.png"
            alt="NaphIsle"
            className="h-6 w-6 rounded-md ring-1 ring-white/15"
          />
          <span className="text-[14px] font-semibold tracking-[-0.01em]">
            NaphIsle Settings
          </span>
        </div>

        <nav className="flex flex-col gap-1">
          {SECTIONS.map(({ id, label, Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectSection(id)}
                className={`relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors ${
                  active
                    ? "font-semibold text-white"
                    : "text-white/55 hover:bg-white/[0.05] hover:text-white"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="settings-sidebar-pill"
                    transition={RAIL_CAPSULE_SPRING}
                    className="pointer-events-none absolute inset-0 rounded-lg bg-white/12 ring-1 ring-white/[0.08]"
                  />
                )}
                <Icon
                  className={`relative z-10 h-4 w-4 shrink-0 ${
                    active ? "text-white" : "text-white/45"
                  }`}
                />
                <span className="relative z-10 truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto space-y-2 border-t border-white/8 pt-3 text-[11px] text-white/40">
          <div className="flex items-center justify-between">
            <span>NaphIsle</span>
            <button
              type="button"
              onClick={() =>
                adapter.openExternalUrl?.(GITHUB_REPO_URL).catch(() => {})
              }
              className="inline-flex items-center gap-1 text-white/55 hover:text-white"
            >
              GitHub
              <ExternalLink className="h-3 w-3" />
            </button>
          </div>
          <div className="text-[10.5px] text-white/30">
            Free · Source-Available
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main
        ref={mainScrollRef}
        className="ni-scroll relative flex-1 overflow-x-hidden overflow-y-auto p-7"
      >
        {actionNotice && (
          <div className="fixed right-6 bottom-5 z-40 rounded-lg border border-white/15 bg-[#18181c] px-3.5 py-2 text-[12px] font-medium text-white shadow-2xl">
            {actionNotice}
          </div>
        )}

        <div className="relative">
          <AnimatePresence
            mode="popLayout"
            initial={false}
            custom={sectionDirRef.current}
          >
            <motion.div
              key={section}
              custom={sectionDirRef.current}
              variants={SETTINGS_SECTION_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              transformTemplate={crispTransformTemplate}
            >
              {section === "appearance" && (
          <div className="max-w-xl space-y-6">
            <div>
              <h1 className="text-[20px] font-bold tracking-[-0.02em]">
                Appearance &amp; Idle Pill
              </h1>
              <p className="mt-1 text-[13px] text-white/50">
                Customize what sits in the closed pill at rest, or turn idle
                slots off for a clean minimal notch.
              </p>
            </div>

            <IdlePillPreview
              settings={settings}
              weather={weather}
              vitals={vitals}
              pinnedFilesCount={pinnedFilesCount}
              unreadInboxCount={unreadInboxCount}
            />

            {/* Idle Closed Pill Slots */}
            <div className="space-y-4 rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <ToggleSwitch
                label="Show idle slots on closed pill"
                hint="Turn off to keep the closed notch completely blank until active."
                checked={settings.idlePill.enabled}
                onChange={(v) =>
                  patch({ idlePill: { ...settings.idlePill, enabled: v } })
                }
              />

              {settings.idlePill.enabled && (
                <>
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1.5">
                      <label className="text-[12px] font-medium text-white/60">
                        Left Slot
                      </label>
                      <select
                        value={settings.idlePill.leftSlot}
                        onChange={(e) =>
                          patch({
                            idlePill: {
                              ...settings.idlePill,
                              leftSlot: e.target.value as IdlePillSlotKind,
                            },
                          })
                        }
                        className="w-full rounded-lg border border-white/12 bg-[#16161a] px-2.5 py-2 text-[12.5px] text-white"
                      >
                        {IDLE_SLOT_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[12px] font-medium text-white/60">
                        Right Slot
                      </label>
                      <select
                        value={settings.idlePill.rightSlot}
                        onChange={(e) =>
                          patch({
                            idlePill: {
                              ...settings.idlePill,
                              rightSlot: e.target.value as IdlePillSlotKind,
                            },
                          })
                        }
                        className="w-full rounded-lg border border-white/12 bg-[#16161a] px-2.5 py-2 text-[12.5px] text-white"
                      >
                        {IDLE_SLOT_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[12.5px] text-white/70">
                      Clock Time Format
                    </span>
                    <div className="flex gap-1.5">
                      {(["auto", "12h", "24h"] as ClockTimeFormat[]).map(
                        (fmt) => (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() =>
                              patch({
                                idlePill: {
                                  ...settings.idlePill,
                                  timeFormat: fmt,
                                },
                              })
                            }
                            className={`ni-press rounded-md px-2.5 py-1 text-[11.5px] font-semibold uppercase ${
                              settings.idlePill.timeFormat === fmt
                                ? "bg-white text-[#0a0a0a]"
                                : "bg-white/8 text-white/65 hover:bg-white/14"
                            }`}
                          >
                            {fmt}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  <p className="text-[11.5px] leading-relaxed text-white/45">
                    {usesLiveVitalsSlot
                      ? "CPU / RAM slot wakes a lightweight 2.5s sampler only while selected. Clicking any idle slot jumps straight to its widget."
                      : "0% idle CPU — active music, timers, privacy alerts, and Live HUDs take over automatically and return to your idle slots when done."}
                  </p>
                </>
              )}
            </div>

            <div className="grid grid-cols-2 gap-5">
              <div className="space-y-2">
                <label className="text-[12.5px] font-medium text-white/65">
                  Shape
                </label>
                <div className="flex gap-2">
                  {(["notch", "floating"] as IslandShape[]).map((sh) => (
                    <button
                      key={sh}
                      type="button"
                      onClick={() => patch({ shape: sh })}
                      className={`ni-press flex-1 rounded-lg px-3 py-2 text-[13px] capitalize ${
                        settings.shape === sh
                          ? "bg-white font-semibold text-[#0a0a0a]"
                          : "bg-white/8 text-white/75 hover:bg-white/12"
                      }`}
                    >
                      {sh}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[12.5px] font-medium text-white/65">
                  Expanded Size
                </label>
                <div className="flex gap-1.5">
                  {(["standard", "wide", "tall"] as IslandSize[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => patch({ size: sz })}
                      className={`ni-press flex-1 rounded-lg px-2.5 py-2 text-[12.5px] capitalize ${
                        settings.size === sz
                          ? "bg-white font-semibold text-[#0a0a0a]"
                          : "bg-white/8 text-white/75 hover:bg-white/12"
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[12.5px] font-medium text-white/65">
                Screen Edge
              </label>
              <div className="flex gap-2">
                {(["top", "bottom", "left", "right"] as IslandEdge[]).map(
                  (ed) => (
                    <button
                      key={ed}
                      type="button"
                      onClick={() => patch({ edge: ed })}
                      className={`ni-press rounded-lg px-3.5 py-2 text-[13px] capitalize ${
                        settings.edge === ed
                          ? "bg-white font-semibold text-[#0a0a0a]"
                          : "bg-white/8 text-white/75 hover:bg-white/12"
                      }`}
                    >
                      {ed}
                    </button>
                  )
                )}
              </div>
            </div>

            {monitors.length > 0 && (
              <div className="space-y-2">
                <label className="text-[12.5px] font-medium text-white/65">
                  Display
                </label>
                <select
                  value={settings.monitorId ?? ""}
                  onChange={(e) =>
                    patch({ monitorId: e.target.value || null })
                  }
                  className="w-full rounded-lg border border-white/12 bg-[#16161a] px-3 py-2 text-[13px] text-white"
                >
                  <option value="">Primary display (automatic)</option>
                  {monitors.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.width}×{m.height})
                      {m.isPrimary ? " · Primary" : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-[12.5px] font-medium text-white/65">
                Island Background Color
              </label>
              <div className="flex items-center gap-2.5">
                <input
                  type="color"
                  value={settings.backgroundColor}
                  onChange={(e) => {
                    const hex = e.target.value;
                    const recent = [
                      hex,
                      ...settings.recentColors.filter((c) => c !== hex),
                    ].slice(0, 8);
                    patch({ backgroundColor: hex, recentColors: recent });
                  }}
                  className="h-9 w-12 cursor-pointer rounded-md border border-white/15 bg-transparent"
                />
                <input
                  type="text"
                  value={settings.backgroundColor}
                  onChange={(e) => patch({ backgroundColor: e.target.value })}
                  className="w-28 rounded-lg border border-white/12 bg-[#16161a] px-2.5 py-1.5 font-mono text-[12.5px] text-white"
                />
                <div className="flex items-center gap-1.5">
                  {settings.recentColors.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      title={hex}
                      onClick={() => patch({ backgroundColor: hex })}
                      className="h-5 w-5 rounded-full border border-white/25 transition-transform hover:scale-110"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {section === "behavior" && (
          <div className="max-w-xl space-y-6">
            <div>
              <h1 className="text-[20px] font-bold tracking-[-0.02em]">
                Behavior &amp; Hotkey
              </h1>
              <p className="mt-1 text-[13px] text-white/50">
                Control auto-hide timing, live event peeking, and a system-wide
                keyboard shortcut to toggle the island from anywhere.
              </p>
            </div>

            {/* Global Toggle Hotkey */}
            <div className="space-y-3.5 rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <ToggleSwitch
                label="Global toggle shortcut"
                hint="Expand or collapse NaphIsle from any window, even while auto-hidden."
                checked={settings.globalHotkey.enabled}
                onChange={(v) =>
                  patch({
                    globalHotkey: { ...settings.globalHotkey, enabled: v },
                  })
                }
              />

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={!settings.globalHotkey.enabled}
                  onClick={() => setRecordingHotkey(true)}
                  onBlur={() => setRecordingHotkey(false)}
                  onKeyDown={(e) => {
                    if (!recordingHotkey) return;
                    e.preventDefault();
                    e.stopPropagation();
                    if (e.key === "Escape") {
                      setRecordingHotkey(false);
                      return;
                    }
                    const next = normalizeRecordedShortcut(e);
                    if (next) {
                      setRecordingHotkey(false);
                      patch({
                        globalHotkey: {
                          ...settings.globalHotkey,
                          shortcut: next,
                        },
                      });
                    }
                  }}
                  className={`min-w-[190px] rounded-lg border px-3.5 py-2 text-left font-mono text-[12.5px] transition-colors disabled:opacity-40 ${
                    recordingHotkey
                      ? "border-white bg-white/15 text-white"
                      : "border-white/15 bg-[#16161a] text-white/90 hover:border-white/30"
                  }`}
                >
                  {recordingHotkey
                    ? "Press keys (e.g. Alt+Shift+N)..."
                    : settings.globalHotkey.shortcut}
                </button>

                <button
                  type="button"
                  disabled={!settings.globalHotkey.enabled}
                  onClick={() =>
                    patch({
                      globalHotkey: {
                        ...settings.globalHotkey,
                        shortcut: DEFAULT_SETTINGS.globalHotkey.shortcut,
                      },
                    })
                  }
                  className="ni-press rounded-lg bg-white/8 px-3 py-2 text-[12px] text-white/75 hover:bg-white/14 disabled:opacity-40"
                >
                  Default
                </button>

                <span
                  className={`ml-auto rounded-full px-2.5 py-1 text-[11px] font-medium ${
                    !settings.globalHotkey.enabled
                      ? "bg-white/8 text-white/45"
                      : hotkeyStatus.registered
                        ? "bg-[#5dd879]/15 text-[#5dd879]"
                        : "bg-[#ffb340]/15 text-[#ffb340]"
                  }`}
                >
                  {!settings.globalHotkey.enabled
                    ? "Disabled"
                    : hotkeyStatus.registered
                      ? "Active"
                      : "Conflict"}
                </span>
              </div>

              {settings.globalHotkey.enabled && hotkeyStatus.error && (
                <p className="text-[11.5px] text-[#ffb340]">
                  {hotkeyStatus.error}
                </p>
              )}
            </div>

            {/* Auto-Hide & Peeking */}
            <div className="space-y-4">
              <ToggleSwitch
                label="Hide over full-screen games & videos"
                hint="Only hides on the monitor where NaphIsle is docked."
                checked={settings.hideOnFullscreen}
                onChange={(v) => patch({ hideOnFullscreen: v })}
              />
              <ToggleSwitch
                label="Hide over maximized / top-edge windows"
                hint="Keeps browser tabs and window titlebars unobstructed."
                checked={settings.hideOnMaximized}
                onChange={(v) => patch({ hideOnMaximized: v })}
              />
              <ToggleSwitch
                label="Reveal island when dwelling on screen center edge"
                checked={settings.hoverToReveal}
                onChange={(v) => patch({ hoverToReveal: v })}
              />

              {settings.hoverToReveal && (
                <div className="rounded-xl border border-white/8 bg-white/[0.025] px-3.5 py-3">
                  <div className="mb-2 flex items-center justify-between text-[12.5px]">
                    <span className="text-white/75">
                      Grace delay before re-hiding after cursor leaves
                    </span>
                    <span className="font-mono text-[12px] text-white/90 tabular-nums">
                      {settings.autoHideDelayMs}ms
                    </span>
                  </div>
                  <input
                    type="range"
                    min={150}
                    max={3000}
                    step={50}
                    value={settings.autoHideDelayMs}
                    onChange={(e) =>
                      patch({ autoHideDelayMs: Number(e.target.value) })
                    }
                    className="w-full accent-white"
                  />
                </div>
              )}

              <ToggleSwitch
                label="Pop down for live alerts & HUDs while hidden"
                hint="Respects Windows Focus Assist / Do Not Disturb automatically."
                checked={settings.peekOnEventsWhileHidden}
                onChange={(v) => patch({ peekOnEventsWhileHidden: v })}
              />
              <ToggleSwitch
                label="Show microphone (orange) & camera (green) privacy dots"
                checked={settings.showPrivacyDots}
                onChange={(v) => patch({ showPrivacyDots: v })}
              />
              <ToggleSwitch
                label="Start NaphIsle when signing in to Windows"
                checked={settings.startWithWindows}
                onChange={(v) => patch({ startWithWindows: v })}
              />
            </div>
          </div>
        )}

        {section === "widgets" && (
          <div className="max-w-xl space-y-5">
            <div className="flex items-end justify-between">
              <div>
                <h1 className="text-[20px] font-bold tracking-[-0.02em]">
                  Widgets
                </h1>
                <p className="mt-1 text-[13px] text-white/50">
                  Toggle which widgets appear on the island and reorder their
                  dot rail sequence.
                </p>
              </div>
              <span className="rounded-full bg-white/8 px-2.5 py-1 text-[11px] font-medium text-white/65 tabular-nums">
                {settings.enabledWidgets.length} of {settings.widgetOrder.length}{" "}
                active
              </span>
            </div>

            <div className="space-y-2">
              {settings.widgetOrder.map((wid, idx) => {
                const enabled = settings.enabledWidgets.includes(wid);
                const meta = WIDGET_META[wid];
                return (
                  <div
                    key={wid}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-medium text-white">
                        {meta.label}
                      </div>
                      <div className="text-[11.5px] text-white/45">
                        {meta.description}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Move ${meta.label} up`}
                        disabled={idx === 0}
                        onClick={() => moveWidget(wid, -1)}
                        className="rounded p-1 text-white/45 hover:bg-white/10 hover:text-white disabled:opacity-25"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${meta.label} down`}
                        disabled={idx === settings.widgetOrder.length - 1}
                        onClick={() => moveWidget(wid, 1)}
                        className="rounded p-1 text-white/45 hover:bg-white/10 hover:text-white disabled:opacity-25"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={`Toggle ${meta.label}`}
                        onClick={() => toggleWidget(wid)}
                        className={`relative ml-1 inline-flex h-[20px] w-[34px] shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                          enabled
                            ? "border-white/20 bg-white"
                            : "border-white/12 bg-white/[0.08]"
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                            enabled
                              ? "translate-x-[16px] bg-[#0a0a0a]"
                              : "translate-x-[2px] bg-white/70"
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {section === "huds" && (
          <div className="max-w-xl space-y-6">
            <div>
              <h1 className="text-[20px] font-bold tracking-[-0.02em]">
                Live HUDs &amp; Weather
              </h1>
              <p className="mt-1 text-[13px] text-white/50">
                Choose which transient Windows hardware HUDs pop into the closed
                pill, and set your local weather city.
              </p>
            </div>

            <div className="space-y-3.5">
              <div className="text-[12.5px] font-semibold text-white/70">
                Closed-Pill Live HUDs
              </div>
              <ToggleSwitch
                label="Power & Battery HUD"
                hint="AC plug/unplug and low-battery warnings."
                checked={settings.liveHuds.power}
                onChange={(v) =>
                  patch({ liveHuds: { ...settings.liveHuds, power: v } })
                }
              />
              <ToggleSwitch
                label="Bluetooth Device HUD"
                hint="Connect/disconnect notifications and headset battery %."
                checked={settings.liveHuds.bluetooth}
                onChange={(v) =>
                  patch({ liveHuds: { ...settings.liveHuds, bluetooth: v } })
                }
              />
              <ToggleSwitch
                label="Keyboard Lock HUD"
                hint="Caps Lock and Num Lock toggles."
                checked={settings.liveHuds.lockKeys}
                onChange={(v) =>
                  patch({ liveHuds: { ...settings.liveHuds, lockKeys: v } })
                }
              />
              <ToggleSwitch
                label="Display Brightness HUD"
                hint="Shows live bar on brightness key and slider changes."
                checked={settings.liveHuds.brightness}
                onChange={(v) =>
                  patch({ liveHuds: { ...settings.liveHuds, brightness: v } })
                }
              />
            </div>

            <div className="space-y-4 border-t border-white/10 pt-5">
              <div className="text-[12.5px] font-semibold text-white/70">
                Weather Location &amp; Units
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[13.5px] text-white/85">
                  Temperature Unit
                </span>
                <div className="flex gap-2">
                  {(["c", "f"] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() =>
                        patch({ weather: { ...settings.weather, unit: u } })
                      }
                      className={`ni-press rounded-lg px-3 py-1.5 text-[12.5px] font-semibold ${
                        settings.weather.unit === u
                          ? "bg-white text-[#0a0a0a]"
                          : "bg-white/8 text-white/70 hover:bg-white/14"
                      }`}
                    >
                      °{u.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <ToggleSwitch
                label="Allow weather in closed idle pill"
                hint="When off, any Weather idle slot hides cleanly."
                checked={settings.weather.showInClosedPill}
                onChange={(v) =>
                  patch({
                    weather: { ...settings.weather, showInClosedPill: v },
                  })
                }
              />

              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2 text-[12.5px]">
                  <span className="text-white/75">
                    {settings.weather.city
                      ? `Active city: ${settings.weather.city}${settings.weather.country ? `, ${settings.weather.country}` : ""}`
                      : "No city configured yet"}
                  </span>
                  <button
                    type="button"
                    disabled={weatherDetecting}
                    onClick={handleWeatherDetect}
                    className="ni-press inline-flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-white/16 disabled:opacity-45"
                  >
                    <MapPin className="h-3 w-3" />
                    {weatherDetecting ? "Detecting..." : "Auto-detect"}
                  </button>
                </div>

                <form onSubmit={handleWeatherSearch} className="flex gap-2">
                  <input
                    type="text"
                    value={weatherQuery}
                    onChange={(e) => setWeatherQuery(e.target.value)}
                    placeholder="Search city (e.g. Manila, Tokyo, London)"
                    className="flex-1 rounded-lg border border-white/12 bg-[#16161a] px-3 py-1.5 text-[12.5px] text-white"
                  />
                  <button
                    type="submit"
                    disabled={weatherSearching || !weatherQuery.trim()}
                    className="ni-press inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-[12px] font-semibold text-[#0a0a0a] disabled:opacity-40"
                  >
                    <Search className="h-3.5 w-3.5" />
                    {weatherSearching ? "..." : "Search"}
                  </button>
                </form>

                {weatherResults.length > 0 && (
                  <div className="space-y-1 pt-1">
                    {weatherResults.map((c) => (
                      <button
                        key={`${c.name}-${c.latitude}-${c.longitude}`}
                        type="button"
                        onClick={() => handlePickWeatherCity(c)}
                        className="flex w-full items-center justify-between rounded-lg bg-white/[0.04] px-3 py-1.5 text-left text-[12px] text-white/85 hover:bg-white/10"
                      >
                        <span>
                          <span className="font-medium text-white">{c.name}</span>
                          <span className="ml-1.5 text-white/50">
                            {[c.admin1, c.country].filter(Boolean).join(", ")}
                          </span>
                        </span>
                        <span className="text-[11px] text-white/45">Select</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {section === "clock" && (
          <div className="max-w-xl space-y-5">
            <div>
              <h1 className="text-[20px] font-bold tracking-[-0.02em]">
                Clock &amp; World Cities
              </h1>
              <p className="mt-1 text-[13px] text-white/55">
                Your local Windows timezone is detected automatically. Choose
                12h/24h formatting and manage world cities below.
              </p>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
              <span className="text-[13px] text-white/80">
                Time Format (Clock widget &amp; idle pill)
              </span>
              <div className="flex gap-1.5">
                {(["auto", "12h", "24h"] as ClockTimeFormat[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() =>
                      patch({
                        idlePill: { ...settings.idlePill, timeFormat: fmt },
                      })
                    }
                    className={`ni-press rounded-md px-2.5 py-1 text-[11.5px] font-semibold uppercase ${
                      settings.idlePill.timeFormat === fmt
                        ? "bg-white text-[#0a0a0a]"
                        : "bg-white/8 text-white/65 hover:bg-white/14"
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              {settings.worldCities.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-[13px]"
                >
                  <div>
                    <span className="font-medium text-white">{c.label}</span>
                    <span className="ml-2.5 font-mono text-[11.5px] text-white/45">
                      {c.timeZone || "System local timezone"}
                    </span>
                  </div>
                  {c.id !== "local" && (
                    <button
                      type="button"
                      aria-label={`Remove ${c.label}`}
                      onClick={() =>
                        patch({
                          worldCities: settings.worldCities.filter(
                            (item) => item.id !== c.id
                          ),
                        })
                      }
                      className="rounded p-1 text-white/40 hover:bg-white/10 hover:text-[#ff7b72]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newCityLabel.trim() || !newCityTz.trim()) return;
                patch({
                  worldCities: [
                    ...settings.worldCities,
                    {
                      id: `city-${Date.now()}`,
                      label: newCityLabel.trim(),
                      timeZone: newCityTz.trim(),
                    },
                  ],
                });
                setNewCityLabel("");
              }}
              className="flex items-center gap-2 pt-1"
            >
              <input
                type="text"
                value={newCityLabel}
                onChange={(e) => setNewCityLabel(e.target.value)}
                placeholder="City label (e.g. Paris)"
                className="flex-1 rounded-lg border border-white/12 bg-[#16161a] px-3 py-2 text-[12.5px] text-white"
              />
              <input
                type="text"
                value={newCityTz}
                onChange={(e) => setNewCityTz(e.target.value)}
                placeholder="IANA zone (e.g. Europe/Paris)"
                className="flex-1 rounded-lg border border-white/12 bg-[#16161a] px-3 py-2 font-mono text-[12px] text-white"
              />
              <button
                type="submit"
                className="ni-press inline-flex items-center gap-1 rounded-lg bg-white px-3 py-2 text-[12.5px] font-semibold text-[#0a0a0a]"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </form>
          </div>
        )}

        {section === "focus" && (
          <div className="max-w-xl space-y-6">
            <div>
              <h1 className="text-[20px] font-bold tracking-[-0.02em]">
                Focus Timer &amp; Zen Mode
              </h1>
              <p className="mt-1 text-[13px] text-white/50">
                Tune Pomodoro intervals, Zen ambient soundscape, screen dimming,
                and completion chimes.
              </p>
            </div>

            <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="text-[12.5px] font-semibold text-white/75">
                Pomodoro &amp; Quick Timer Durations (minutes)
              </div>
              <div className="grid grid-cols-2 gap-3">
                {[
                  {
                    label: "Focus session",
                    value: settings.focus.workMinutes,
                    min: 5,
                    max: 90,
                    onChange: (n: number) =>
                      patch({ focus: { ...settings.focus, workMinutes: n } }),
                  },
                  {
                    label: "Short break",
                    value: settings.focus.shortBreakMinutes,
                    min: 1,
                    max: 30,
                    onChange: (n: number) =>
                      patch({
                        focus: { ...settings.focus, shortBreakMinutes: n },
                      }),
                  },
                  {
                    label: "Long break",
                    value: settings.focus.longBreakMinutes,
                    min: 5,
                    max: 60,
                    onChange: (n: number) =>
                      patch({
                        focus: { ...settings.focus, longBreakMinutes: n },
                      }),
                  },
                  {
                    label: "Sessions per long break",
                    value: settings.focus.workSessions,
                    min: 1,
                    max: 8,
                    onChange: (n: number) =>
                      patch({ focus: { ...settings.focus, workSessions: n } }),
                  },
                  {
                    label: "Zen session",
                    value: settings.focus.zenMinutes,
                    min: 5,
                    max: 120,
                    onChange: (n: number) =>
                      patch({ focus: { ...settings.focus, zenMinutes: n } }),
                  },
                  {
                    label: "Quick timer default",
                    value: settings.focus.timerMinutes,
                    min: 1,
                    max: 120,
                    onChange: (n: number) =>
                      patch({ focus: { ...settings.focus, timerMinutes: n } }),
                  },
                ].map((field) => (
                  <label
                    key={field.label}
                    className="flex flex-col gap-1 text-[12px] text-white/65"
                  >
                    <span>{field.label}</span>
                    <input
                      type="number"
                      min={field.min}
                      max={field.max}
                      value={field.value}
                      onChange={(e) => {
                        const parsed = Number(e.target.value);
                        if (!Number.isNaN(parsed)) {
                          field.onChange(
                            Math.max(field.min, Math.min(field.max, parsed))
                          );
                        }
                      }}
                      className="rounded-lg border border-white/12 bg-[#16161a] px-2.5 py-1.5 font-mono text-[13px] text-white tabular-nums"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-4 rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between">
                <span className="text-[13px] text-white/80">
                  Zen Ambient Noise
                </span>
                <div className="flex gap-1.5">
                  {(["off", "white", "pink", "brown"] as const).map((noise) => (
                    <button
                      key={noise}
                      type="button"
                      onClick={() =>
                        patch({
                          focus: { ...settings.focus, zenNoise: noise },
                        })
                      }
                      className={`ni-press rounded-md px-2.5 py-1 text-[11.5px] font-semibold capitalize ${
                        settings.focus.zenNoise === noise
                          ? "bg-white text-[#0a0a0a]"
                          : "bg-white/8 text-white/65 hover:bg-white/14"
                      }`}
                    >
                      {noise}
                    </button>
                  ))}
                </div>
              </div>

              <ToggleSwitch
                label="Dim & tint screen during Zen sessions"
                checked={settings.focus.zenDimScreen}
                onChange={(v) =>
                  patch({ focus: { ...settings.focus, zenDimScreen: v } })
                }
              />

              {settings.focus.zenDimScreen && (
                <div className="grid grid-cols-[1fr_auto] items-center gap-4 pt-1">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12px]">
                      <span className="text-white/65">Dim opacity</span>
                      <span className="font-mono text-white/85 tabular-nums">
                        {Math.round(settings.focus.zenDimOpacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.15}
                      max={0.85}
                      step={0.05}
                      value={settings.focus.zenDimOpacity}
                      onChange={(e) =>
                        patch({
                          focus: {
                            ...settings.focus,
                            zenDimOpacity: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full accent-white"
                    />
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <span className="text-[11.5px] text-white/55">Tint</span>
                    <input
                      type="color"
                      value={settings.focus.zenTintColor}
                      onChange={(e) =>
                        patch({
                          focus: {
                            ...settings.focus,
                            zenTintColor: e.target.value,
                          },
                        })
                      }
                      className="h-8 w-10 cursor-pointer rounded border border-white/15 bg-transparent"
                    />
                  </div>
                </div>
              )}

              <ToggleSwitch
                label="Play completion chime"
                checked={settings.focus.chimeEnabled}
                onChange={(v) =>
                  patch({ focus: { ...settings.focus, chimeEnabled: v } })
                }
              />
            </div>
          </div>
        )}

        {section === "agents" && (
          <div className="max-w-xl space-y-5">
            <h1 className="text-[20px] font-bold tracking-[-0.02em]">
              Coding Agents Bridge
            </h1>
            <p className="text-[13px] leading-relaxed text-white/60">
              NaphIsle only displays coding tools that are actively running on
              your PC (such as Cursor, Windsurf, Antigravity, Codex, Copilot,
              Aider, or Claude Code) plus live hooks sent to{" "}
              <code className="rounded bg-white/10 px-1.5 py-0.5 text-white">
                http://127.0.0.1:{bridgePort ?? "..."}
              </code>
              . You can also send local Inbox notifications to{" "}
              <code className="rounded bg-white/10 px-1.5 py-0.5 text-white">
                /notify
              </code>
              .
            </p>
            <div className="relative">
              <pre className="overflow-x-auto rounded-xl border border-white/10 bg-[#08080a] p-4 text-[11.5px] text-white/85">
                {claudeHookSnippet}
              </pre>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(claudeHookSnippet);
                  setCopiedHook(true);
                  setTimeout(() => setCopiedHook(false), 1500);
                }}
                className="ni-press absolute top-3 right-3 inline-flex items-center gap-1 rounded-md bg-white/12 px-2.5 py-1 text-[11px] text-white hover:bg-white/20"
              >
                {copiedHook ? (
                  <>
                    <Check className="h-3 w-3 text-[#5dd879]" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" /> Copy hook JSON
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {section === "privacy" && (
          <div className="max-w-xl space-y-6">
            <div>
              <h1 className="text-[20px] font-bold tracking-[-0.02em]">
                Privacy &amp; Local Data
              </h1>
              <p className="mt-1 text-[13px] leading-relaxed text-white/55">
                All notes, clipboard items, notification history, pinned files,
                and settings live exclusively in{" "}
                <code className="rounded bg-white/10 px-1.5 py-0.5 text-white">
                  %LOCALAPPDATA%\NaphIsle
                </code>
                .
              </p>
            </div>

            {/* Ignored Privacy Apps (already wired in Rust privacy_dots.rs) */}
            <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div>
                <div className="text-[13px] font-semibold text-white">
                  Ignored Camera &amp; Mic Apps
                </div>
                <p className="mt-0.5 text-[11.5px] text-white/45">
                  Silence privacy dots and alerts for background apps that hold
                  an audio/camera device open (e.g. OBS Studio, NVIDIA
                  Broadcast).
                </p>
              </div>

              {settings.ignoredPrivacyApps.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {settings.ignoredPrivacyApps.map((appName) => (
                    <span
                      key={appName}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-2.5 py-1 text-[12px] text-white/85"
                    >
                      {appName}
                      <button
                        type="button"
                        aria-label={`Remove ${appName}`}
                        onClick={() =>
                          patch({
                            ignoredPrivacyApps:
                              settings.ignoredPrivacyApps.filter(
                                (a) => a !== appName
                              ),
                          })
                        }
                        className="rounded-full text-white/45 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = newIgnoredApp.trim();
                  if (!clean) return;
                  if (
                    !settings.ignoredPrivacyApps.some(
                      (a) => a.toLowerCase() === clean.toLowerCase()
                    )
                  ) {
                    patch({
                      ignoredPrivacyApps: [
                        ...settings.ignoredPrivacyApps,
                        clean,
                      ],
                    });
                  }
                  setNewIgnoredApp("");
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={newIgnoredApp}
                  onChange={(e) => setNewIgnoredApp(e.target.value)}
                  placeholder="App name (e.g. OBS Studio, Discord)"
                  className="flex-1 rounded-lg border border-white/12 bg-[#16161a] px-3 py-1.5 text-[12.5px] text-white"
                />
                <button
                  type="submit"
                  disabled={!newIgnoredApp.trim()}
                  className="ni-press inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-[12px] font-semibold text-[#0a0a0a] disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" /> Ignore
                </button>
              </form>
            </div>

            {/* Updates & Version (strictly on-demand, zero background polling) */}
            <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-semibold text-white">
                      Updates &amp; Version
                    </span>
                    {appVersion && (
                      <span className="rounded-md border border-white/10 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] font-medium text-white/75">
                        v{appVersion}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-white/45">
                    Zero background polling — only contacts GitHub Releases when
                    you click.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCheckForUpdates}
                  disabled={checkingUpdates}
                  className="ni-press shrink-0 rounded-lg bg-white px-3 py-1.5 text-[12px] font-semibold text-[#0a0a0a] disabled:opacity-50"
                >
                  {checkingUpdates ? "Checking…" : "Check for Updates"}
                </button>
              </div>

              {updateResult && updateResult.status === "up-to-date" && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-400/20 bg-emerald-400/[0.08] px-3 py-2 text-[12px] text-emerald-200">
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                  <span>
                    Up to date
                    {(updateResult.currentVersion || appVersion) &&
                      ` (v${updateResult.currentVersion || appVersion})`}
                  </span>
                </div>
              )}

              {updateResult && updateResult.status === "update-available" && (
                <div className="space-y-2.5 rounded-lg border border-white/15 bg-white/[0.05] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[12.5px] font-medium text-white">
                      NaphIsle v{updateResult.latestVersion ?? "latest"} is
                      available
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleInstallUpdate}
                        disabled={installingUpdate}
                        className="ni-press inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#0a0a0a] disabled:opacity-60"
                      >
                        {installingUpdate
                          ? updateProgress?.stage === "installing"
                            ? "Installing…"
                            : updateProgress?.percent != null
                              ? `Downloading ${updateProgress.percent}%`
                              : "Downloading…"
                          : "Download & Install"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const targetUrl =
                            updateResult.releaseUrl || GITHUB_RELEASES_URL;
                          adapter.openExternalUrl?.(targetUrl).catch(() => {});
                        }}
                        className="ni-press inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11.5px] font-medium text-white/80 hover:bg-white/12 hover:text-white"
                      >
                        Manual download
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  {installingUpdate && (
                    <div className="space-y-1.5">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-white transition-all duration-200"
                          style={{
                            width: `${updateProgress?.percent ?? 18}%`,
                          }}
                        />
                      </div>
                      <p className="text-[11px] text-white/55">
                        {updateProgress?.message ??
                          (updateProgress?.percent != null
                            ? `Downloading verified update (${updateProgress.percent}%)...`
                            : "Downloading verified update...")}
                      </p>
                    </div>
                  )}
                  {!installingUpdate &&
                    updateProgress?.stage === "error" &&
                    updateProgress.message && (
                      <p className="text-[11.5px] leading-relaxed text-[#ffb4ae]">
                        {updateProgress.message}
                      </p>
                    )}
                  {updateResult.releaseNotes && (
                    <p className="whitespace-pre-line text-[11.5px] leading-relaxed text-white/60">
                      {updateResult.releaseNotes}
                    </p>
                  )}
                </div>
              )}

              {updateResult && updateResult.status === "error" && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-[#ff7b72]/25 bg-[#ff7b72]/[0.08] px-3 py-2 text-[12px] text-[#ffb4ae]">
                  <span className="min-w-0">
                    {updateResult.error || "Could not reach GitHub Releases."}
                  </span>
                  <button
                    type="button"
                    onClick={handleCheckForUpdates}
                    disabled={checkingUpdates}
                    className="ni-press shrink-0 rounded-md border border-[#ff7b72]/35 bg-[#ff7b72]/15 px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-[#ff7b72]/25 disabled:opacity-50"
                  >
                    Retry
                  </button>
                </div>
              )}
            </div>

            {/* Data Actions & Reset */}
            <div className="space-y-3 border-t border-white/10 pt-5">
              <div className="text-[12.5px] font-semibold text-white/70">
                Storage &amp; Reset
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => invoke("open_data_dir").catch(() => {})}
                  className="ni-press rounded-lg bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[#0a0a0a]"
                >
                  Open Data Folder
                </button>
                <button
                  type="button"
                  onClick={() => {
                    adapter
                      .clearClipboard(false)
                      .then(() => showNotice("Clipboard history cleared"))
                      .catch(() => {});
                  }}
                  className="ni-press rounded-lg bg-white/10 px-3.5 py-2 text-[12.5px] text-white hover:bg-white/15"
                >
                  Clear Clipboard History
                </button>
                <button
                  type="button"
                  onClick={() => {
                    adapter
                      .clearNotifications()
                      .then(() => showNotice("Inbox history cleared"))
                      .catch(() => {});
                  }}
                  className="ni-press rounded-lg bg-white/10 px-3.5 py-2 text-[12.5px] text-white hover:bg-white/15"
                >
                  Clear Inbox History
                </button>
                <button
                  type="button"
                  onClick={() => {
                    adapter
                      .clearPinnedFiles?.()
                      .then(() => showNotice("Pinned files shelf cleared"))
                      .catch(() => {});
                  }}
                  className="ni-press rounded-lg bg-white/10 px-3.5 py-2 text-[12.5px] text-white hover:bg-white/15"
                >
                  Clear Pinned Files
                </button>
              </div>

              <div className="pt-2">
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="ni-press inline-flex items-center gap-1.5 rounded-lg border border-[#ff7b72]/30 bg-[#ff7b72]/10 px-3.5 py-2 text-[12.5px] font-medium text-[#ff938b] hover:bg-[#ff7b72]/18"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Settings to Defaults
                  </button>
                ) : (
                  <div className="flex items-center gap-2.5">
                    <span className="text-[12.5px] text-white/75">
                      Restore all settings to factory defaults?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmReset(false);
                        adapter
                          .resetSettings?.()
                          .then((fresh) => {
                            setSettings(fresh);
                            showNotice("Settings restored to defaults");
                          })
                          .catch(() => {});
                      }}
                      className="ni-press rounded-lg bg-[#ff6b6b] px-3 py-1.5 text-[12px] font-semibold text-white"
                    >
                      Confirm Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="ni-press rounded-lg bg-white/10 px-3 py-1.5 text-[12px] text-white/80 hover:bg-white/15"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
