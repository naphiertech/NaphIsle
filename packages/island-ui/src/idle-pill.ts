import type {
  ClockTimeFormat,
  IdlePillSettings,
  IdlePillSlotKind,
  IslandShape,
  SystemVitalsState,
  WeatherState,
  WidgetId,
} from "@naphisle/island-core";

export interface ResolvedIdleSlot {
  kind: Exclude<IdlePillSlotKind, "none">;
  /** Approximate character length used for snug pill auto-sizing. */
  approxChars: number;
}

export interface IdlePillResolution {
  left: ResolvedIdleSlot | null;
  right: ResolvedIdleSlot | null;
  layout: "pair" | "single" | "empty";
}

export function resolveUse24Hour(timeFormat: ClockTimeFormat): boolean {
  if (timeFormat === "24h") return true;
  if (timeFormat === "12h") return false;
  try {
    return Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hour12 === false;
  } catch {
    return false;
  }
}

export function formatIdleClockLabel(
  date: Date | number,
  timeFormat: ClockTimeFormat
): string {
  const hour12 =
    timeFormat === "12h" ? true : timeFormat === "24h" ? false : undefined;
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: hour12 === false ? "2-digit" : "numeric",
      minute: "2-digit",
      ...(hour12 !== undefined ? { hour12 } : {}),
    }).format(date);
  } catch {
    const d = typeof date === "number" ? new Date(date) : date;
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
}

export function formatIdleDateLabel(date: Date | number): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      day: "numeric",
    }).format(date);
  } catch {
    const d = typeof date === "number" ? new Date(date) : date;
    return `${d.getMonth() + 1}/${d.getDate()}`;
  }
}

export function resolveIdleSlotClickWidget(
  slot: Exclude<IdlePillSlotKind, "none">,
  visibleWidgets: readonly WidgetId[],
  fallbackWidget: WidgetId
): WidgetId {
  let target: WidgetId = fallbackWidget;
  switch (slot) {
    case "clock":
    case "date":
      target = "clock";
      break;
    case "weather":
      target = "weather";
      break;
    case "battery":
    case "vitals":
      target = "vitals";
      break;
    case "files":
      target = "files";
      break;
    case "inbox":
      target = "inbox";
      break;
  }
  return visibleWidgets.includes(target) ? target : fallbackWidget;
}

function resolveSingleSlot(
  kind: IdlePillSlotKind,
  input: {
    weatherReady: boolean;
    weatherShowInPill: boolean;
    batteryPercent: number | null;
    batteryPresent: boolean;
    pinnedFilesCount: number;
    unreadInboxCount: number;
    vitalsReady: boolean;
    timeFormat: ClockTimeFormat;
  }
): ResolvedIdleSlot | null {
  switch (kind) {
    case "none":
      return null;
    case "clock":
      return {
        kind: "clock",
        approxChars: input.timeFormat === "24h" ? 5 : 7,
      };
    case "date":
      return { kind: "date", approxChars: 6 };
    case "weather":
      if (!input.weatherReady || !input.weatherShowInPill) return null;
      return { kind: "weather", approxChars: 6 };
    case "battery":
      if (!input.batteryPresent || input.batteryPercent === null) return null;
      return { kind: "battery", approxChars: 6 };
    case "files":
      if (input.pinnedFilesCount <= 0) return null;
      return { kind: "files", approxChars: 4 };
    case "inbox":
      if (input.unreadInboxCount <= 0) return null;
      return { kind: "inbox", approxChars: 4 };
    case "vitals":
      return {
        kind: "vitals",
        approxChars: input.vitalsReady ? 9 : 7,
      };
  }
}

export function resolveIdlePillSlots(input: {
  idlePill: IdlePillSettings;
  weather: Pick<WeatherState, "status" | "city">;
  weatherShowInClosedPill: boolean;
  vitals: Pick<SystemVitalsState, "batteryPresent" | "batteryPercent" | "timestamp">;
  pinnedFilesCount: number;
  unreadInboxCount: number;
}): IdlePillResolution {
  if (!input.idlePill.enabled) {
    return { left: null, right: null, layout: "empty" };
  }

  const weatherReady = input.weather.status === "ready" && Boolean(input.weather.city);
  const ctx = {
    weatherReady,
    weatherShowInPill: input.weatherShowInClosedPill,
    batteryPercent: input.vitals.batteryPercent,
    batteryPresent: input.vitals.batteryPresent,
    pinnedFilesCount: input.pinnedFilesCount,
    unreadInboxCount: input.unreadInboxCount,
    vitalsReady: input.vitals.timestamp > 0,
    timeFormat: input.idlePill.timeFormat,
  };

  // Default balanced pair fallback: if Left=Clock + Right=Weather and user hasn't picked
  // a weather city yet, pair Date (left) + Clock (right) so the notch stays balanced.
  if (
    input.idlePill.leftSlot === "clock" &&
    input.idlePill.rightSlot === "weather" &&
    (!weatherReady || !input.weatherShowInClosedPill)
  ) {
    return {
      left: { kind: "date", approxChars: 6 },
      right: {
        kind: "clock",
        approxChars: input.idlePill.timeFormat === "24h" ? 5 : 7,
      },
      layout: "pair",
    };
  }

  const left = resolveSingleSlot(input.idlePill.leftSlot, ctx);
  const right = resolveSingleSlot(input.idlePill.rightSlot, ctx);

  if (left && right) {
    return { left, right, layout: "pair" };
  }
  if (left || right) {
    return { left, right, layout: "single" };
  }
  return { left: null, right: null, layout: "empty" };
}

export function computeIdlePillBounds(input: {
  shape: IslandShape;
  resolution: IdlePillResolution;
  hasLeftIndicators: boolean;
  hasRightIndicators: boolean;
}): { width: number; height: number } {
  const { shape, resolution, hasLeftIndicators, hasRightIndicators } = input;
  const indicatorPad = (hasLeftIndicators ? 22 : 0) + (hasRightIndicators ? 16 : 0);

  if (resolution.layout === "empty") {
    if (!hasLeftIndicators && !hasRightIndicators) {
      return shape === "floating"
        ? { width: 148, height: 30 }
        : { width: 152, height: 30 };
    }
    return {
      width: Math.max(156, 148 + indicatorPad),
      height: 32,
    };
  }

  if (resolution.layout === "single") {
    const slot = resolution.left ?? resolution.right!;
    const est = Math.ceil((74 + slot.approxChars * 7.2 + indicatorPad) / 4) * 4;
    const minW = hasLeftIndicators || hasRightIndicators ? 176 : 152;
    return {
      width: Math.max(minW, Math.min(220, est)),
      height: 32,
    };
  }

  const totalChars =
    (resolution.left?.approxChars ?? 0) + (resolution.right?.approxChars ?? 0);
  const est = Math.ceil((108 + totalChars * 7.2 + indicatorPad) / 4) * 4;
  return {
    width: Math.max(204, Math.min(284, est)),
    height: 32,
  };
}
