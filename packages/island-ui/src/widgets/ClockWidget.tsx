"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  MoonIcon as Moon,
  SettingsIcon as Settings,
  SunIcon as Sun,
} from "@solar-icons/react/bold-duotone";
import type { ClockTimeFormat, WorldClockCity } from "@naphisle/island-core";
import { resolveUse24Hour } from "../idle-pill";
import {
  CLOCK_CITY_VARIANTS,
  LIQUID_PILL_SPRING,
  crispTransformTemplate,
} from "../motion";
import { Tooltip } from "../Tooltip";

export interface ClockWidgetProps {
  cities: WorldClockCity[];
  timeFormat?: ClockTimeFormat;
  onTimeFormatChange?: (format: ClockTimeFormat) => void;
  onOpenSettings: () => void;
}

function getUtcOffsetMinutes(date: Date, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "shortOffset",
    }).formatToParts(date);
    const raw = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT";
    const match = raw.match(/(?:GMT|UTC)([+-])(\d{1,2})(?::?(\d{2}))?/);
    if (!match) return 0;
    const sign = match[1] === "-" ? -1 : 1;
    const h = Number(match[2] ?? 0);
    const m = Number(match[3] ?? 0);
    return sign * (h * 60 + m);
  } catch {
    return 0;
  }
}

function getUtcOffsetLabel(date: Date, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "shortOffset",
    }).formatToParts(date);
    const tzPart = parts.find((p) => p.type === "timeZoneName")?.value ?? "UTC";
    return tzPart.replace("GMT", "UTC");
  } catch {
    return "UTC";
  }
}

function formatHourDelta(cityOffsetMin: number, localOffsetMin: number): string {
  const diffMin = cityOffsetMin - localOffsetMin;
  if (diffMin === 0) return "Local";
  const sign = diffMin > 0 ? "+" : "-";
  const abs = Math.abs(diffMin);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  return mins === 0 ? `${sign}${hours}h` : `${sign}${hours}h${mins}`;
}

export const ClockWidget = React.memo(function ClockWidget({
  cities,
  timeFormat = "auto",
  onTimeFormatChange,
  onOpenSettings,
}: ClockWidgetProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [localUse24h, setLocalUse24h] = useState(() => resolveUse24Hour(timeFormat));

  useEffect(() => {
    setLocalUse24h(resolveUse24Hour(timeFormat));
  }, [timeFormat]);

  const use24h = timeFormat === "auto" ? localUse24h : timeFormat === "24h";

  const toggle24h = () => {
    const next24 = !use24h;
    setLocalUse24h(next24);
    onTimeFormatChange?.(next24 ? "24h" : "12h");
  };

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const systemTz = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    []
  );
  const systemCityName = useMemo(() => {
    const seg = systemTz.split("/").pop() ?? "Local";
    return seg.replace(/_/g, " ");
  }, [systemTz]);

  const safeCities = useMemo(() => {
    const raw =
      cities.length > 0
        ? cities
        : [{ id: "local", label: systemCityName, timeZone: systemTz }];
    return raw.map((c) =>
      !c.timeZone
        ? {
            ...c,
            label: c.label === "Local" ? systemCityName : c.label,
            timeZone: systemTz,
          }
        : c
    );
  }, [cities, systemCityName, systemTz]);

  const cityPillId = `clock-city-pill-${useId()}`;
  const [selectedId, setSelectedId] = useState<string>(safeCities[0]!.id);
  const cityDirectionRef = useRef<-1 | 1>(1);
  const selectedCity =
    safeCities.find((c) => c.id === selectedId) ?? safeCities[0]!;

  const selectCity = (nextId: string) => {
    if (nextId === selectedCity.id) return;
    const prevIdx = safeCities.findIndex((c) => c.id === selectedCity.id);
    const nextIdx = safeCities.findIndex((c) => c.id === nextId);
    cityDirectionRef.current = nextIdx >= prevIdx ? 1 : -1;
    setSelectedId(nextId);
  };

  const date = useMemo(() => new Date(nowMs), [nowMs]);
  const localOffsetMin = useMemo(
    () => getUtcOffsetMinutes(date, systemTz),
    [date, systemTz]
  );

  const hero = useMemo(() => {
    try {
      const weekday = new Intl.DateTimeFormat("en-US", {
        timeZone: selectedCity.timeZone,
        weekday: "long",
      }).format(date);
      const monthDay = new Intl.DateTimeFormat("en-US", {
        timeZone: selectedCity.timeZone,
        month: "short",
        day: "numeric",
      }).format(date);
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: selectedCity.timeZone,
        hour: use24h ? "2-digit" : "numeric",
        minute: "2-digit",
        second: "2-digit",
        hour12: !use24h,
      }).formatToParts(date);
      const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
      const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
      const second = parts.find((p) => p.type === "second")?.value ?? "00";
      const period = parts.find((p) => p.type === "dayPeriod")?.value ?? "";
      const offset = getUtcOffsetLabel(date, selectedCity.timeZone);
      const hour24 = Number(
        new Intl.DateTimeFormat("en-US", {
          timeZone: selectedCity.timeZone,
          hour: "numeric",
          hour12: false,
        }).format(date)
      );
      const isDay = hour24 >= 6 && hour24 < 19;
      return { weekday, monthDay, hour, minute, second, period, offset, isDay };
    } catch {
      return {
        weekday: "Today",
        monthDay: "",
        hour: date.toTimeString().slice(0, 2),
        minute: date.toTimeString().slice(3, 5),
        second: date.toTimeString().slice(6, 8),
        period: "",
        offset: "UTC",
        isDay: true,
      };
    }
  }, [date, selectedCity.timeZone, use24h]);

  const cityRows = useMemo(() => {
    return safeCities.slice(0, 4).map((city) => {
      try {
        const mini = new Intl.DateTimeFormat("en-US", {
          timeZone: city.timeZone,
          hour: use24h ? "2-digit" : "numeric",
          minute: "2-digit",
          hour12: !use24h,
        }).format(date);
        const h24 = Number(
          new Intl.DateTimeFormat("en-US", {
            timeZone: city.timeZone,
            hour: "numeric",
            hour12: false,
          }).format(date)
        );
        const offMin = getUtcOffsetMinutes(date, city.timeZone);
        return {
          ...city,
          mini: mini.replace(/\s?(AM|PM)/i, (m) => m.trim().toLowerCase().slice(0, 1)),
          isDay: h24 >= 6 && h24 < 19,
          delta: formatHourDelta(offMin, localOffsetMin),
        };
      } catch {
        return { ...city, mini: "--:--", isDay: true, delta: "" };
      }
    });
  }, [safeCities, date, use24h, localOffsetMin]);

  const colonBright = Number(hero.second) % 2 === 0;

  return (
    <div className="flex h-full w-full items-stretch gap-3.5 px-1 py-0.5">
      {/* Left: Precision Hero Instrument */}
      <div className="relative flex min-w-0 flex-1 flex-col justify-between overflow-hidden py-1">
        <AnimatePresence
          mode="popLayout"
          initial={false}
          custom={cityDirectionRef.current}
        >
          <motion.div
            key={selectedCity.id}
            custom={cityDirectionRef.current}
            variants={CLOCK_CITY_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transformTemplate={crispTransformTemplate}
            className="flex flex-1 flex-col justify-between"
          >
            {/* Top Date Eyebrow */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11.5px] font-medium tracking-[-0.01em] text-white/62">
                {hero.isDay ? (
                  <Sun className="h-3 w-3 shrink-0 text-[#ffb340]/85" />
                ) : (
                  <Moon className="h-3 w-3 shrink-0 text-[#93c5fd]/75" />
                )}
                <span className="truncate">
                  {hero.weekday}, {hero.monthDay}
                </span>
              </div>
            </div>

            {/* Center Big Tabular Time with Live Seconds */}
            <div className="flex items-baseline gap-1">
              <span className="text-[46px] leading-none font-light tracking-[-0.045em] text-white tabular-nums">
                {hero.hour}
                <span
                  className="inline-block px-[1px] transition-opacity duration-300"
                  style={{ opacity: colonBright ? 0.92 : 0.32 }}
                >
                  :
                </span>
                {hero.minute}
              </span>
              <div className="ml-1 flex flex-col justify-end pb-0.5 leading-tight">
                {hero.period && (
                  <span className="text-[10.5px] font-semibold tracking-[0.06em] text-white/75">
                    {hero.period}
                  </span>
                )}
                <span className="text-[11px] font-normal text-white/35 tabular-nums">
                  :{hero.second}
                </span>
              </div>
            </div>

            {/* Bottom Location + 12H/24H Switch */}
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] text-white/48">
                <span className="font-medium text-white/72">{selectedCity.label}</span>
                <span className="mx-1.5 text-white/22">·</span>
                <span>{hero.offset}</span>
              </span>

              <Tooltip label={use24h ? "Switch to 12-hour" : "Switch to 24-hour"} side="top">
                <button
                  type="button"
                  aria-label={use24h ? "Switch to 12-hour clock" : "Switch to 24-hour clock"}
                  onClick={toggle24h}
                  className="ni-press shrink-0 rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[9.5px] font-semibold tracking-wider text-white/55 hover:bg-white/[0.12] hover:text-white"
                >
                  {use24h ? "24H" : "12H"}
                </button>
              </Tooltip>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Subtle Hairline Divider */}
      <div className="my-1.5 w-px shrink-0 bg-white/[0.08]" />

      {/* Right: World Clock Matrix + Anchored Settings */}
      <div className="flex w-[158px] shrink-0 flex-col justify-between py-0.5">
        <div className="flex items-center justify-between px-1.5 pb-1">
          <span className="text-[9.5px] font-semibold tracking-[0.14em] text-white/35 uppercase">
            World
          </span>
          <Tooltip label="Clock & world cities" side="left">
            <button
              type="button"
              aria-label="Clock settings"
              onClick={onOpenSettings}
              className="ni-press flex h-5 w-5 items-center justify-center rounded-md text-white/40 hover:bg-white/10 hover:text-white/90"
            >
              <Settings className="h-3 w-3" />
            </button>
          </Tooltip>
        </div>

        <div className="flex flex-1 flex-col justify-center gap-0.5">
          {cityRows.map((city) => {
            const active = city.id === selectedCity.id;
            return (
              <button
                key={city.id}
                type="button"
                onClick={() => selectCity(city.id)}
                className={`ni-press relative flex items-center justify-between gap-1.5 rounded-lg px-2 py-1 text-left transition-colors ${
                  active
                    ? "text-white"
                    : "text-white/48 hover:bg-white/[0.04] hover:text-white/80"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={cityPillId}
                    transition={LIQUID_PILL_SPRING}
                    className="absolute inset-0 rounded-lg bg-white/[0.09] ring-1 ring-white/[0.08]"
                  />
                )}
                <div className="relative z-10 flex min-w-0 items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full transition-colors ${
                      active
                        ? "bg-white"
                        : city.isDay
                          ? "bg-[#ffb340]/55"
                          : "bg-white/20"
                    }`}
                  />
                  <span className={`truncate text-[11.5px] ${active ? "font-semibold" : "font-normal"}`}>
                    {city.label}
                  </span>
                </div>
                <div className="relative z-10 flex shrink-0 items-baseline gap-1 tabular-nums">
                  <span className={`text-[11px] ${active ? "font-medium text-white/90" : "text-white/55"}`}>
                    {city.mini}
                  </span>
                  {city.delta !== "Local" && (
                    <span className="text-[9px] text-white/32">{city.delta}</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});
