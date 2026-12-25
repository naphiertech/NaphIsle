"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  SquareArrowRightUpIcon as ExternalLink,
  SendSquareIcon as Send,
} from "@solar-icons/react/bold-duotone";
import type { AgentPromptResponse, CodingAgentsState } from "@naphisle/island-core";
import { formatDuration } from "../time";
import { LIQUID_PILL_SPRING } from "../motion";

export interface CodingAgentsWidgetProps {
  state: CodingAgentsState;
  onRespond: (promptId: string, response: AgentPromptResponse) => void;
  onFocusWindow: (sessionId: string) => void;
}

type AgentsTab = "sessions" | "usage";

export const CodingAgentsWidget = React.memo(function CodingAgentsWidget({
  state,
  onRespond,
  onFocusWindow,
}: CodingAgentsWidgetProps) {
  const [tab, setTab] = useState<AgentsTab>("sessions");
  const [customOpen, setCustomOpen] = useState(false);
  const [customAnswer, setCustomAnswer] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (state.activePrompt) {
    const prompt = state.activePrompt;
    return (
      <div className="flex h-full w-full flex-col justify-between gap-1.5 px-1 py-0.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#ffb340] shadow-[0_0_8px_rgba(255,179,64,0.85)]" />
            <span className="text-[12.5px] font-semibold text-white">
              {prompt.title}
            </span>
          </div>
          <button
            type="button"
            aria-label={`Go to ${prompt.providerLabel}`}
            title={`Go to ${prompt.providerLabel}`}
            onClick={() => onFocusWindow(prompt.sessionId)}
            className="ni-press flex h-6 w-6 items-center justify-center rounded-md text-white/50 hover:bg-white/10 hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>

        <p className="text-[11.5px] text-white/60">{prompt.question}</p>

        <div className="ni-scroll flex flex-1 flex-col gap-1 overflow-y-auto pr-0.5">
          {prompt.options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onRespond(prompt.id, { optionId: opt.id })}
              className="ni-press flex w-full items-baseline gap-2 rounded-lg px-2 py-1 text-left transition-colors hover:bg-white/10"
            >
              <span className="shrink-0 text-[11.5px] font-semibold text-white">
                {opt.label}
              </span>
              <span className="truncate text-[11px] text-white/45">
                {opt.description}
              </span>
            </button>
          ))}

          {prompt.allowCustomAnswer && !customOpen && (
            <button
              type="button"
              onClick={() => setCustomOpen(true)}
              className="ni-press flex w-full items-baseline gap-2 rounded-lg px-2 py-1 text-left transition-colors hover:bg-white/10"
            >
              <span className="shrink-0 text-[11.5px] font-semibold text-white">
                Other
              </span>
              <span className="truncate text-[11px] text-white/45">
                Type your own answer
              </span>
            </button>
          )}

          {customOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!customAnswer.trim()) return;
                onRespond(prompt.id, {
                  optionId: "other",
                  customText: customAnswer.trim(),
                });
                setCustomAnswer("");
                setCustomOpen(false);
              }}
              className="flex items-center gap-1.5 pt-0.5"
            >
              <input
                type="text"
                autoFocus
                value={customAnswer}
                onChange={(e) => setCustomAnswer(e.target.value)}
                placeholder="Type your response..."
                className="h-7 flex-1 rounded-lg bg-white/10 px-2.5 text-[11.5px] text-white placeholder:text-white/40 focus:outline-none focus:ring-1 focus:ring-white/30"
              />
              <button
                type="submit"
                aria-label="Send answer"
                className="ni-press flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#0a0a0a]"
              >
                <Send className="h-3 w-3" />
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const hasUsage = state.usage.length > 0;
  const activeTab: AgentsTab = hasUsage ? tab : "sessions";

  return (
    <div className="flex h-full w-full flex-col gap-2 px-1 py-0.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-full bg-white/[0.05] p-0.5">
          {(hasUsage ? (["sessions", "usage"] as const) : (["sessions"] as const)).map((t) => {
            const active = activeTab === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`relative rounded-full px-2.5 py-0.5 text-[10.5px] capitalize ${
                  active ? "font-semibold text-white" : "text-white/50 hover:text-white/80"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="agents-tab-pill"
                    transition={LIQUID_PILL_SPRING}
                    className="absolute inset-0 rounded-full bg-white/14"
                  />
                )}
                <span className="relative z-10">{t}</span>
              </button>
            );
          })}
        </div>

        <span className="text-[10px] text-white/35">
          {state.sessions.filter((s) => s.status === "working" || s.status === "needs-input").length}{" "}
          active
        </span>
      </div>

      {activeTab === "sessions" ? (
        <div
          onWheel={(e) => e.stopPropagation()}
          className="ni-scroll flex flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5"
        >
          {state.sessions.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-1 text-center">
              <span className="text-[12px] font-medium text-white/65">
                No active coding agents
              </span>
              <span className="max-w-[260px] text-[10.5px] text-white/38">
                Launch Cursor, Windsurf, Codex, Copilot, or connect a local hook
                to see live sessions here.
              </span>
            </div>
          ) : (
            state.sessions.map((sess) => {
              const elapsedSec = Math.max(0, Math.floor((nowMs - sess.startedAt) / 1000));
              const dotColor =
                sess.status === "working"
                  ? "bg-[#ffb340]"
                  : sess.status === "needs-input"
                    ? "bg-[#6ea8fe]"
                    : "bg-[#5dd879]";
              return (
                <div
                  key={sess.id}
                  onClick={() => onFocusWindow(sess.id)}
                  className="group flex cursor-pointer items-center justify-between gap-2 rounded-xl bg-white/[0.055] px-2.5 py-2 transition-colors hover:bg-white/[0.1]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotColor}`} />
                      <span className="shrink-0 text-[11.5px] font-semibold text-white">
                        {sess.providerLabel}
                      </span>
                      <span className="truncate text-[10px] text-white/40">
                        {sess.workspace}
                      </span>
                    </div>
                    <p
                      className={`mt-0.5 truncate text-[10.5px] ${
                        sess.status === "working"
                          ? "ni-shimmer-text"
                          : "text-white/55"
                      }`}
                    >
                      {sess.summary}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-0.5">
                    <span className="text-[10.5px] font-medium text-white/65">
                      {formatDuration(elapsedSec)}
                    </span>
                    {sess.todosTotal > 0 && (
                      <span className="text-[9.5px] text-white/35">
                        {sess.todosDone}/{sess.todosTotal} · {sess.contextPercent}%
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-center gap-3 px-1">
          {state.usage.map((quota) => (
            <div key={quota.label} className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-white">{quota.label}</span>
                <span className="text-white/50">
                  {quota.usedPercent}% · {quota.resetLabel}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                <motion.div
                  className="h-full rounded-full bg-white/85"
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, quota.usedPercent)}%` }}
                  transition={LIQUID_PILL_SPRING}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
