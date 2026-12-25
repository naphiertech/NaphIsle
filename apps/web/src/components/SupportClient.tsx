"use client";

import React, { useState } from "react";
import {
  CheckCircleIcon as CheckCircle2,
  AltArrowDownIcon as ChevronDown,
} from "@solar-icons/react/bold-duotone";

const FAQS = [
  {
    q: "What is NaphIsle?",
    a: "NaphIsle is a free, source-available Dynamic Island–style utility for Windows 10 and 11 built in Rust (Tauri v2). It anchors quietly to any screen edge and expands with liquid spring physics to show 12 native widgets — Clock, Now Playing with synced lyrics, Focus Timer, Notes, Inbox, Clipboard, Volume Mixer, Quick Controls & Eyedropper, Weather, System Vitals, Coding Agents, and Files — plus closed-pill Windows Live HUDs.",
  },
  {
    q: "Is NaphIsle really free with no subscription or account?",
    a: "Yes. NaphIsle is 100% free forever for personal use with no trial timer, no account system, no telemetry, and no paywall. The full source code is publicly readable on GitHub under our Source-Available Personal Use License.",
  },
  {
    q: "How does it behave over full-screen games and videos?",
    a: "NaphIsle monitors Windows fullscreen and maximized window state via Win32 DWM & SHQueryUserNotificationState. When a full-screen game or video starts, it retracts into a thin edge sensor and stays hidden when the pointer is hidden.",
  },
  {
    q: "Can I place it on the bottom, left, right, or as a floating pill?",
    a: "Yes. Open Settings → General & Appearance to switch between Notch and Floating shapes, dock to Top, Bottom, Left, or Right edges, choose Standard, Wide, or Tall sizes, pick any connected monitor, and customize background & text colors.",
  },
  {
    q: "How does the Coding Agents widget connect to Claude Code and Codex?",
    a: "NaphIsle runs a localhost-only HTTP hook bridge on 127.0.0.1 and watches local session directories (~/.claude and ~/.codex). In Settings → Coding Agents you can inspect the hook port and wire Claude Code hooks so permission and question prompts pop up right inside the island.",
  },
  {
    q: "How does the Inbox widget read Windows notifications?",
    a: "NaphIsle uses WinRT UserNotificationListener when registered with a Windows package identity (MSIX / sparse package), and also exposes a local loopback notification bridge for instant unpackaged development and custom automation alerts.",
  },
  {
    q: "Where are my notes, clipboard history, and settings saved?",
    a: "Everything is stored locally in %LOCALAPPDATA%\\NaphIsle (SQLite database + settings.json). Nothing is ever uploaded to any server.",
  },
  {
    q: "How light is NaphIsle on CPU, GPU, and RAM?",
    a: "Because the Windows subsystems run in native Rust and idle widgets suspend polling when collapsed, NaphIsle targets <0.1% idle CPU, 0% idle GPU, and ~65 MB memory.",
  },
];

const CATEGORIES = [
  "Bug report",
  "Feature request",
  "Idea",
  "General question",
] as const;

export function SupportClient() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("Feature request");
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  return (
    <div className="mx-auto max-w-[920px] px-4 py-16 sm:px-8">
      <p className="text-[13.5px] font-medium text-[#6b6b6b]">Support</p>
      <h1 className="mt-2 text-[40px] leading-[1.08] font-bold tracking-[-0.035em] text-[#111111] sm:text-[52px]">
        Questions &amp; feedback.
      </h1>

      {/* FAQ Accordion */}
      <section id="faq" className="mt-12">
        <h2 className="text-[20px] font-bold tracking-[-0.02em] text-[#111111]">
          Frequently asked questions
        </h2>
        <div className="mt-5 divide-y divide-[#e2e2e2] border-t border-b border-[#e2e2e2]">
          {FAQS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 py-4 text-left"
                >
                  <span className="flex items-baseline gap-4">
                    <span className="font-mono text-[12px] text-[#8a8a8a]">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="text-[15.5px] font-semibold text-[#111111]">
                      {item.q}
                    </span>
                  </span>
                  <ChevronDown
                    data-open={isOpen ? "true" : "false"}
                    className="ni-acc-chevron h-4 w-4 shrink-0 text-[#6b6b6b]"
                  />
                </button>
                <div
                  data-open={isOpen ? "true" : "false"}
                  className="ni-acc-panel"
                >
                  <div className="ni-acc-panel-inner">
                    <p className="pb-5 pl-9 text-[14.5px] leading-relaxed text-[#525252]">
                      {item.a}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Feedback Form */}
      <section id="feedback" className="mt-16">
        <h2 className="text-[20px] font-bold tracking-[-0.02em] text-[#111111]">
          Send feedback
        </h2>
        <p className="mt-2 text-[14.5px] text-[#6b6b6b]">
          Draft a bug report or feature idea locally — zero external tracking.
        </p>

        {submitted ? (
          <div className="mt-6 flex items-center gap-3 rounded-2xl border border-[#1a7f37]/30 bg-[#1a7f37]/5 p-5 text-[14.5px] text-[#111111]">
            <CheckCircle2 className="h-5 w-5 text-[#1a7f37]" />
            <div>
              <strong>Feedback recorded locally.</strong> Thank you for helping
              improve NaphIsle.
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!subject.trim() || !message.trim()) return;
              setSubmitted(true);
            }}
            className="mt-6 space-y-5 rounded-2xl border border-[#e2e2e2] bg-white p-6 shadow-2xs"
          >
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`ni-press rounded-full px-3.5 py-1.5 text-[13px] font-medium ${
                    category === cat
                      ? "bg-[#0a0a0a] text-white"
                      : "bg-[#f2f2f2] text-[#2e2e2e] hover:bg-[#e8e8e8]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-[13px] font-medium text-[#2e2e2e]">
                Name (optional)
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="rounded-xl border border-[#e2e2e2] bg-[#fafafa] px-3.5 py-2.5 text-[14px] text-[#111111] focus:border-[#111111] focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-[13px] font-medium text-[#2e2e2e]">
                Subject
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Short summary"
                  className="rounded-xl border border-[#e2e2e2] bg-[#fafafa] px-3.5 py-2.5 text-[14px] text-[#111111] focus:border-[#111111] focus:outline-none"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1.5 text-[13px] font-medium text-[#2e2e2e]">
              Message
              <textarea
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us what happened or what you'd like to see..."
                className="rounded-xl border border-[#e2e2e2] bg-[#fafafa] px-3.5 py-2.5 text-[14px] text-[#111111] focus:border-[#111111] focus:outline-none"
              />
            </label>

            <button
              type="submit"
              className="ni-press rounded-full bg-[#0a0a0a] px-6 py-2.5 text-[14px] font-semibold text-white hover:bg-[#222222]"
            >
              Submit {category.toLowerCase()}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
