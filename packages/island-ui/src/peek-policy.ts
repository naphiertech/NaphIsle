import type {
  AutoHideState,
  GlobalHotkeySettings,
  IslandBackendAdapter,
  LiveHudEvent,
  NaphIsleSettings,
  WidgetId,
} from "@naphisle/island-core";

export const DEFAULT_WELCOME_HOTKEY = "Alt+Shift+N";

export function formatFirstLaunchWelcomeMessage(
  hotkey?: Pick<GlobalHotkeySettings, "enabled" | "shortcut">
): string {
  if (!hotkey) {
    return `NaphIsle is ready · ${DEFAULT_WELCOME_HOTKEY} or hover`;
  }
  const shortcut = hotkey.shortcut.trim();
  if (hotkey.enabled && shortcut.length > 0) {
    return `NaphIsle is ready · ${shortcut} or hover`;
  }
  return "NaphIsle is ready · Hover to open";
}

export function shouldTriggerFirstLaunchPeek(
  mode: IslandBackendAdapter["mode"],
  hasCompletedFirstLaunch: boolean
): boolean {
  return mode === "desktop" && !hasCompletedFirstLaunch;
}

export type PeekPriority = "passive" | "hardware" | "critical";

export function classifyLiveHudPriority(hud: LiveHudEvent): PeekPriority {
  switch (hud.kind) {
    case "focus-complete":
      return "critical";
    case "power":
      return hud.lowBattery ? "critical" : "hardware";
    case "privacy":
      return "passive";
    case "volume":
    case "brightness":
    case "bluetooth":
    case "lock-key":
    case "color-picked":
      return "hardware";
  }
}

export function shouldAllowEventPeek(input: {
  hideState: AutoHideState;
  hideOnMaximized: boolean;
  hideOnFullscreen: boolean;
  peekOnEventsWhileHidden: boolean;
  priority: PeekPriority;
  alwaysShowWhenActive?: boolean;
  bypassFocusAssist?: boolean;
}): boolean {
  const isHidden =
    (input.hideState.mode === "maximized" && input.hideOnMaximized) ||
    (input.hideState.mode === "fullscreen" && input.hideOnFullscreen);

  if (!isHidden) {
    return false;
  }

  if (input.alwaysShowWhenActive) {
    return true;
  }

  if (!input.peekOnEventsWhileHidden) {
    return false;
  }

  if (input.hideState.mode === "fullscreen") {
    return input.priority === "critical";
  }

  if (
    input.priority === "passive" &&
    input.hideState.focusAssistQuiet &&
    !input.bypassFocusAssist
  ) {
    return false;
  }

  return true;
}

export function evaluateActiveEventPeek(input: {
  expanded: boolean;
  hideState: AutoHideState;
  settings: Pick<
    NaphIsleSettings,
    "hideOnMaximized" | "hideOnFullscreen" | "peekOnEventsWhileHidden"
  >;
  bannerActive: boolean;
  eyedropperActive: boolean;
  liveHud: LiveHudEvent | null;
  mediaPeekActive: boolean;
  welcomePeekActive?: boolean;
}): boolean {
  if (input.expanded) {
    return false;
  }

  const base = {
    hideState: input.hideState,
    hideOnMaximized: input.settings.hideOnMaximized,
    hideOnFullscreen: input.settings.hideOnFullscreen,
    peekOnEventsWhileHidden: input.settings.peekOnEventsWhileHidden,
  };

  if (
    input.eyedropperActive &&
    shouldAllowEventPeek({
      ...base,
      priority: "hardware",
      alwaysShowWhenActive: true,
    })
  ) {
    return true;
  }

  if (
    input.liveHud &&
    shouldAllowEventPeek({
      ...base,
      priority: classifyLiveHudPriority(input.liveHud),
    })
  ) {
    return true;
  }

  if (
    input.bannerActive &&
    shouldAllowEventPeek({
      ...base,
      priority: "passive",
      // Incoming Windows & /notify banners are already Focus-Assist-gated in Rust;
      // bypassing here ensures explicit test notifications still peek while maximized.
      bypassFocusAssist: true,
    })
  ) {
    return true;
  }

  if (
    input.mediaPeekActive &&
    shouldAllowEventPeek({
      ...base,
      priority: "passive",
    })
  ) {
    return true;
  }

  if (
    input.welcomePeekActive &&
    shouldAllowEventPeek({
      ...base,
      priority: "passive",
      bypassFocusAssist: true,
    })
  ) {
    return true;
  }

  return false;
}

export function resolvePeekClickWidget(input: {
  bannerActive: boolean;
  eyedropperActive: boolean;
  liveHud: LiveHudEvent | null;
  mediaPeekActive: boolean;
  visibleWidgets: readonly WidgetId[];
  fallbackWidget: WidgetId;
}): WidgetId {
  let target: WidgetId | null = null;

  if (input.bannerActive) {
    target = "inbox";
  } else if (input.eyedropperActive) {
    target = "controls";
  } else if (input.liveHud) {
    switch (input.liveHud.kind) {
      case "volume":
        target = "volume-mixer";
        break;
      case "brightness":
      case "power":
      case "bluetooth":
      case "color-picked":
        target = "controls";
        break;
      case "focus-complete":
        target = "focus-timer";
        break;
      case "lock-key":
      case "privacy":
        target = null;
        break;
    }
  } else if (input.mediaPeekActive) {
    target = "now-playing";
  }

  if (target !== null && input.visibleWidgets.includes(target)) {
    return target;
  }

  return input.fallbackWidget;
}
