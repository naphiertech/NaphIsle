"use client";

import React, { useEffect, useState } from "react";
import {
  CloudIcon as Cloud,
  FogIcon as CloudFog,
  CloudBoltIcon as CloudLightning,
  CloudRainIcon as CloudRain,
  CloudSnowfallIcon as CloudSnow,
  WaterdropIcon as Droplets,
  MapPointIcon as MapPin,
  MoonIcon as Moon,
  RefreshIcon as RefreshCw,
  MagnifierIcon as Search,
  SunIcon as Sun,
  WindIcon as Wind,
  CloseIcon as X,
} from "@solar-icons/react/bold-duotone";
import type { WeatherCityResult, WeatherState } from "@naphisle/island-core";
import { Tooltip } from "../Tooltip";

export interface WeatherWidgetProps {
  weather: WeatherState;
  unit: "c" | "f";
  onToggleUnit: (unit: "c" | "f") => void;
  onRefresh: () => void;
  onSearchCities: (query: string) => Promise<WeatherCityResult[]>;
  onDetectCity: () => Promise<WeatherCityResult | null>;
  onSelectCity: (city: WeatherCityResult) => Promise<void>;
}

export function formatWeatherTemp(tempC: number, unit: "c" | "f"): string {
  const val = unit === "f" ? (tempC * 9) / 5 + 32 : tempC;
  return `${Math.round(val)}°`;
}

export function WeatherConditionIcon({
  code,
  isDay,
  className = "h-5 w-5",
}: {
  code: number;
  isDay: boolean;
  className?: string;
}) {
  if (code === 0 || code === 1) {
    return isDay ? (
      <Sun className={`${className} text-[#ffd166]`} />
    ) : (
      <Moon className={`${className} text-[#a5b4fc]`} />
    );
  }
  if (code === 45 || code === 48) {
    return <CloudFog className={`${className} text-white/65`} />;
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return <CloudRain className={`${className} text-[#6ea8fe]`} />;
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return <CloudSnow className={`${className} text-[#bae6fd]`} />;
  }
  if (code >= 95) {
    return <CloudLightning className={`${className} text-[#fbbf24]`} />;
  }
  return <Cloud className={`${className} text-white/80`} />;
}

export const WeatherWidget = React.memo(function WeatherWidget({
  weather,
  unit,
  onToggleUnit,
  onRefresh,
  onSearchCities,
  onDetectCity,
  onSelectCity,
}: WeatherWidgetProps) {
  const [searching, setSearching] = useState(weather.status === "unconfigured");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<WeatherCityResult[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (weather.status === "unconfigured") {
      setSearching(true);
    }
  }, [weather.status]);

  useEffect(() => {
    if (!searching) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }
    let alive = true;
    const timer = setTimeout(() => {
      onSearchCities(trimmed)
        .then((res) => {
          if (alive) setResults(res);
        })
        .catch(() => {});
    }, 220);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [searching, query, onSearchCities]);

  const handlePick = async (city: WeatherCityResult) => {
    setBusy(true);
    try {
      await onSelectCity(city);
      setSearching(false);
      setQuery("");
      setResults([]);
    } finally {
      setBusy(false);
    }
  };

  const handleDetect = async () => {
    setBusy(true);
    try {
      const detected = await onDetectCity();
      if (detected) {
        await onSelectCity(detected);
        setSearching(false);
        setQuery("");
        setResults([]);
      }
    } finally {
      setBusy(false);
    }
  };

  if (searching) {
    return (
      <div className="flex h-full w-full flex-col gap-2 select-none">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold text-white">
            Choose Weather City
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={handleDetect}
              className="ni-press inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10.5px] font-medium text-white/85 hover:bg-white/16 disabled:opacity-45"
            >
              <MapPin className="h-3 w-3" />
              <span>{busy ? "Detecting..." : "Detect"}</span>
            </button>
            {weather.status === "ready" && (
              <button
                type="button"
                aria-label="Cancel city search"
                onClick={() => setSearching(false)}
                className="ni-press flex h-6 w-6 items-center justify-center rounded-lg bg-white/[0.07] text-white/65 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search city (e.g. Tokyo, London, Manila)..."
            className="w-full rounded-xl border border-white/12 bg-white/[0.06] py-1.5 pr-3 pl-8 text-[12px] text-white placeholder:text-white/35 focus:border-white/30 focus:outline-none"
          />
        </div>

        <div className="ni-scroll flex-1 space-y-1 overflow-y-auto pr-0.5">
          {results.length > 0 ? (
            results.map((c) => (
              <button
                key={`${c.name}-${c.latitude}-${c.longitude}`}
                type="button"
                disabled={busy}
                onClick={() => handlePick(c)}
                className="ni-press flex w-full items-center justify-between rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-left transition-colors hover:bg-white/[0.1]"
              >
                <span className="truncate text-[12px] font-medium text-white">
                  {c.name}
                </span>
                <span className="ml-2 shrink-0 text-[10.5px] text-white/45">
                  {[c.admin1, c.country].filter(Boolean).join(", ")}
                </span>
              </button>
            ))
          ) : (
            <p className="pt-2 text-center text-[11px] text-white/40">
              {query.trim().length >= 2
                ? "No matching cities found."
                : "Type a city name or click Detect to fetch keyless Open-Meteo weather."}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (weather.status === "error") {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-center select-none">
        <Cloud className="h-6 w-6 text-white/35" />
        <p className="text-[12px] font-medium text-white/80">
          {weather.errorMessage ?? "Unable to load forecast"}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            className="ni-press rounded-lg bg-white px-3 py-1 text-[11px] font-semibold text-[#0a0a0a]"
          >
            Retry
          </button>
          <button
            type="button"
            onClick={() => setSearching(true)}
            className="ni-press rounded-lg bg-white/10 px-3 py-1 text-[11px] font-medium text-white/80"
          >
            Change city
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col justify-between gap-2 select-none">
      {/* Top: Current Hero + Unit & Refresh Controls */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.05]">
            <WeatherConditionIcon
              code={weather.weatherCode}
              isDay={weather.isDay}
              className="h-6 w-6"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="text-[28px] leading-none font-bold tracking-[-0.03em] text-white tabular-nums">
                {formatWeatherTemp(weather.tempC, unit)}
              </span>
              <span className="truncate text-[12px] font-medium text-white/75">
                {weather.conditionLabel}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSearching(true)}
              className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-white/50 hover:text-white/85"
            >
              <MapPin className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">
                {weather.city}
                {weather.region ? ` · ${weather.region}` : ""}
              </span>
            </button>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onToggleUnit(unit === "c" ? "f" : "c")}
            className="ni-press rounded-lg bg-white/[0.08] px-2 py-1 text-[10.5px] font-semibold text-white/85 hover:bg-white/[0.15]"
          >
            °{unit.toUpperCase()}
          </button>
          <Tooltip label="Refresh forecast" side="bottom">
            <button
              type="button"
              aria-label="Refresh weather"
              onClick={onRefresh}
              className="ni-press flex h-6 w-6 items-center justify-center rounded-lg bg-white/[0.07] text-white/65 hover:bg-white/[0.14] hover:text-white"
            >
              <RefreshCw className="h-3 w-3" />
            </button>
          </Tooltip>
          <Tooltip label="Change city" side="bottom">
            <button
              type="button"
              aria-label="Change weather city"
              onClick={() => setSearching(true)}
              className="ni-press flex h-6 w-6 items-center justify-center rounded-lg bg-white/[0.07] text-white/65 hover:bg-white/[0.14] hover:text-white"
            >
              <Search className="h-3 w-3" />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Middle: High/Low + Humidity + Wind compact stats */}
      <div className="flex items-center gap-3 text-[10.5px] text-white/55 tabular-nums">
        <span>
          H:{formatWeatherTemp(weather.highC, unit)} · L:
          {formatWeatherTemp(weather.lowC, unit)}
        </span>
        <span className="inline-flex items-center gap-1">
          <Droplets className="h-3 w-3 text-[#6ea8fe]/80" />
          {weather.humidity}%
        </span>
        <span className="inline-flex items-center gap-1">
          <Wind className="h-3 w-3 text-white/55" />
          {Math.round(weather.windKmh)} km/h
        </span>
      </div>

      {/* Bottom: 5-Hour Mini Strip */}
      <div className="grid grid-cols-5 gap-1.5">
        {weather.hourly.slice(0, 5).map((pt, idx) => (
          <div
            key={`${pt.timeLabel}-${idx}`}
            className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-1.5 ${
              idx === 0
                ? "border-white/15 bg-white/[0.09]"
                : "border-white/[0.06] bg-white/[0.03]"
            }`}
          >
            <span className="text-[9.5px] font-medium text-white/55">
              {pt.timeLabel}
            </span>
            <WeatherConditionIcon
              code={pt.weatherCode}
              isDay={pt.isDay}
              className="h-3.5 w-3.5"
            />
            <span className="text-[11px] font-semibold text-white tabular-nums">
              {formatWeatherTemp(pt.tempC, unit)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
});
