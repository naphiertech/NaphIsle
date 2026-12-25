"use client";

import React, { useEffect, useState } from "react";
import {
  Pulse2Icon as Activity,
  BatteryChargeIcon as BatteryCharging,
  BatteryFullIcon as BatteryFull,
  CpuIcon as Cpu,
  CloseIcon as X,
} from "@solar-icons/react/bold-duotone";
import type { SystemVitalsState } from "@naphisle/island-core";

export interface SystemVitalsWidgetProps {
  vitals: SystemVitalsState;
  onTerminateProcess: (pid: number) => void;
}

function formatNetRate(kbps: number): string {
  if (kbps >= 1024) {
    return `${(kbps / 1024).toFixed(1)} MB/s`;
  }
  return `${Math.round(kbps)} KB/s`;
}

function Sparkline({
  values,
  color,
  maxOverride,
}: {
  values: number[];
  color: string;
  maxOverride?: number;
}) {
  const safe = values.length >= 2 ? values : [0, values[0] ?? 0];
  const maxVal = Math.max(maxOverride ?? 0, ...safe, 1);
  const w = 96;
  const h = 24;
  const points = safe
    .map((v, i) => {
      const x = (i / (safe.length - 1)) * w;
      const y = h - Math.max(1, Math.min(h - 1, (v / maxVal) * (h - 3))) - 1;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="h-6 w-full overflow-visible"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export const SystemVitalsWidget = React.memo(function SystemVitalsWidget({
  vitals,
  onTerminateProcess,
}: SystemVitalsWidgetProps) {
  const [confirmPid, setConfirmPid] = useState<number | null>(null);

  useEffect(() => {
    if (confirmPid === null) return;
    const t = setTimeout(() => setConfirmPid(null), 3500);
    return () => clearTimeout(t);
  }, [confirmPid]);

  return (
    <div className="flex h-full w-full flex-col justify-between gap-2 select-none">
      {/* Metric Sparkline Cards: CPU, RAM, Network */}
      <div className="grid grid-cols-3 gap-1.5">
        <div className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-1.5">
          <div className="flex items-baseline justify-between">
            <span className="text-[9.5px] font-medium text-white/50">CPU</span>
            <span className="text-[13px] font-bold text-white tabular-nums">
              {vitals.cpuPercent}%
            </span>
          </div>
          <Sparkline values={vitals.cpuHistory} color="#6ea8fe" maxOverride={100} />
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-1.5">
          <div className="flex items-baseline justify-between gap-1">
            <span className="text-[9.5px] font-medium text-white/50">RAM</span>
            <span className="truncate text-[11px] font-semibold text-white tabular-nums">
              {vitals.ramUsedGb.toFixed(1)}/{vitals.ramTotalGb.toFixed(0)}G
            </span>
          </div>
          <Sparkline values={vitals.ramHistory} color="#5dd879" maxOverride={100} />
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-1.5">
          <div className="flex items-baseline justify-between gap-1">
            <span className="text-[9.5px] font-medium text-white/50">NET</span>
            <span className="truncate text-[10px] font-semibold text-white tabular-nums">
              ↓{formatNetRate(vitals.netDownKbps)}
            </span>
          </div>
          <Sparkline values={vitals.netHistory} color="#c084fc" />
        </div>
      </div>

      {/* Top Processes Header + Optional Battery Readout */}
      <div className="flex items-center justify-between px-0.5 text-[10px] text-white/45">
        <span className="inline-flex items-center gap-1 font-medium text-white/60">
          <Activity className="h-3 w-3" />
          Top Processes
        </span>
        <div className="flex items-center gap-2.5 tabular-nums">
          <span>↑ {formatNetRate(vitals.netUpKbps)}</span>
          {vitals.batteryPresent && vitals.batteryPercent !== null && (
            <span
              className={`inline-flex items-center gap-1 font-medium ${
                vitals.batteryCharging
                  ? "text-[#5dd879]"
                  : vitals.batteryPercent <= 20
                    ? "text-[#ff6b6b]"
                    : "text-white/70"
              }`}
            >
              {vitals.batteryCharging ? (
                <BatteryCharging className="h-3 w-3" />
              ) : (
                <BatteryFull className="h-3 w-3" />
              )}
              {vitals.batteryPercent}%
            </span>
          )}
        </div>
      </div>

      {/* Top 3 Processes List with 2-Step Safe End Task */}
      <div className="flex flex-1 flex-col justify-center gap-1">
        {vitals.topProcesses.length === 0 ? (
          <div className="py-3 text-center text-[11px] text-white/40">
            Sampling live processes...
          </div>
        ) : (
          vitals.topProcesses.slice(0, 3).map((proc) => {
            const isConfirming = confirmPid === proc.pid;
            return (
              <div
                key={proc.pid}
                className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.03] px-2 py-1"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  {proc.iconDataUrl ? (
                    <img
                      src={proc.iconDataUrl}
                      alt=""
                      className="h-4 w-4 shrink-0 rounded-[4px] object-contain"
                    />
                  ) : (
                    <Cpu className="h-3.5 w-3.5 shrink-0 text-white/45" />
                  )}
                  <span className="truncate text-[11.5px] font-medium text-white/90">
                    {proc.name}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-2 text-[10.5px] text-white/55 tabular-nums">
                  <span className="w-10 text-right">{proc.cpuPercent.toFixed(1)}%</span>
                  <span className="w-12 text-right">{proc.memoryMb} MB</span>
                  {proc.canTerminate ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (isConfirming) {
                          setConfirmPid(null);
                          onTerminateProcess(proc.pid);
                        } else {
                          setConfirmPid(proc.pid);
                        }
                      }}
                      className={`ni-press inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                        isConfirming
                          ? "bg-[#ff6b6b] text-[#0a0a0a]"
                          : "bg-white/[0.07] text-white/55 hover:bg-[#ff6b6b]/20 hover:text-[#ff8a8a]"
                      }`}
                    >
                      {isConfirming ? (
                        "Confirm"
                      ) : (
                        <X className="h-2.5 w-2.5" />
                      )}
                    </button>
                  ) : (
                    <span className="w-5" />
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
});
