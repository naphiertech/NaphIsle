"use client";

import React, { useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import {
  AltArrowDownIcon as ChevronDown,
  CheckCircleIcon as CheckCircle2,
  CopyIcon,
  DangerCircleIcon,
  SquareArrowRightUpIcon,
} from "@solar-icons/react/bold-duotone";
import {
  BUG_AREAS,
  BUG_SEVERITIES,
  buildFeedbackPayload,
  countWords,
  createInitialFeedbackDrafts,
  FEATURE_AREAS,
  FEEDBACK_CATEGORIES,
  getCategoryMeta,
  IDEA_THEMES,
  MAX_EXPECTED_WORDS,
  MAX_FEEDBACK_WORDS,
  QUESTION_TOPICS,
  validateFeedbackDraft,
  WINDOWS_VERSIONS,
  type FeedbackCategoryId,
  type FeedbackDraftMap,
  type FeedbackValidationErrors,
  type FormattedFeedbackPayload,
} from "@/lib/feedback-validation";
import { GITHUB_ISSUES_NEW_URL, GITHUB_ISSUES_URL } from "@/lib/site";
import { TurnstileWidget } from "./TurnstileWidget";

const TURNSTILE_SITE_KEY = (
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ""
).trim();

type FaqCategory =
  | "All"
  | "Getting Started"
  | "Features & HUDs"
  | "Privacy & License";

interface FaqItem {
  category: Exclude<FaqCategory, "All">;
  q: string;
  a: React.ReactNode;
}

const FAQ_CATEGORIES: readonly FaqCategory[] = [
  "All",
  "Getting Started",
  "Features & HUDs",
  "Privacy & License",
];

const FAQS: readonly FaqItem[] = [
  {
    category: "Getting Started",
    q: "What is Bezell?",
    a: "Bezell is a free, source-available Dynamic Island–style utility for Windows 10 and 11 built natively in Rust (Tauri v2). It anchors quietly to any screen edge and expands with 360Hz+ liquid spring physics to give you 12 local-first widgets — Clock, Now Playing with synced lyrics & Cross-Source Media Switching, Focus Timer, Notes, Inbox, Clipboard, Volume Mixer, Quick Controls & Color Eyedropper, Keyless Weather, System Vitals, Coding Agents, and a drag-and-drop Files shelf — plus closed-pill Windows Live HUDs.",
  },
  {
    category: "Privacy & License",
    q: "Is Bezell really free with no subscription or account?",
    a: (
      <>
        Yes. Bezell is 100% free forever for personal use with no trial timer,
        no account system, no analytics, and no paywall. Every line of source
        code is publicly readable on GitHub under the{" "}
        <Link
          href="/terms"
          className="font-medium text-ink underline decoration-black/25 underline-offset-4 hover:decoration-black"
        >
          Bezell Source-Available Personal Use License
        </Link>
        .
      </>
    ),
  },
  {
    category: "Features & HUDs",
    q: "Can I customize the closed idle pill or make it completely blank?",
    a: "Yes. Open Settings → Appearance & Idle to pick independent Left and Right closed-pill slots — Clock, Date, Weather, Battery, Pinned Files, Unread Inbox, CPU / RAM, or None — or turn off the Idle Pill Display switch for a minimal blank stealth notch. Clicking any idle slot jumps straight to its matching widget.",
  },
  {
    category: "Features & HUDs",
    q: "How does auto-hide behave over maximized windows and fullscreen games?",
    a: "Bezell uses tiered Win32 DWM & notification-state detection. Over maximized windows, it collapses quietly into a thin edge sensor and peeks down smoothly whenever an alert arrives (Caps/Num Lock, Bluetooth battery, power, media switches, notifications, or camera/mic activity) without stealing window focus. Over fullscreen games, videos, or Windows Focus Assist, it stays tucked away whenever the cursor is hidden. You can adjust the hide delay in Settings → Behavior & Hotkey.",
  },
  {
    category: "Getting Started",
    q: "Can I move Bezell to another edge, use a floating pill, or toggle it with a shortcut?",
    a: "Yes. In Settings → Appearance & Idle you can switch between Notch and Floating shapes, dock to Top, Bottom, Left, or Right edges, choose Standard, Wide, or Tall sizes, pick any connected monitor, and customize colors. Press Alt+Shift+N (rebindable in Settings → Behavior & Hotkey) or left-click the system tray icon to expand or collapse from anywhere. Right-click the tray icon for Keep Awake, Pause Clipboard, Start with Windows, Position & Shape, and Re-anchor Island.",
  },
  {
    category: "Features & HUDs",
    q: "How do Cross-Source Media Switching and synced lyrics work?",
    a: "Bezell monitors every active Windows SMTC media session at once. When multiple desktop or browser players (such as Spotify, YouTube Music, Chrome, Edge, or VLC) are active, clickable source pills appear at the top of Now Playing so you can switch playback controls without leaving your window. Synced lyrics resolve automatically via LRCLIB, YouTube Music timed lyrics, and lyrics.ovh with zero API keys and cache locally in SQLite.",
  },
  {
    category: "Privacy & License",
    q: "How do Camera & Microphone privacy alerts work?",
    a: "Bezell reads Windows' local CapabilityAccessManager registry state only — it never opens, captures, or records your microphone or camera. When an app or browser meeting tab (such as Google Meet, Zoom, or Discord) activates your mic or webcam, the island identifies the active app and displays a live privacy indicator. You can silence trusted apps anytime under Settings → Privacy & Data.",
  },
  {
    category: "Features & HUDs",
    q: "How does the drag-and-drop Files shelf work?",
    a: "Drag any file toward the screen edge where Bezell is docked to wake the island with a drop prompt and pin it as a lightweight local path reference (files are never copied or uploaded). You can also drag pinned files back out of the island directly into browsers, chat apps, or File Explorer using native Windows OLE drag-and-drop.",
  },
  {
    category: "Getting Started",
    q: "How do Coding Agents and Inbox notifications connect?",
    a: "Coding Agents runs a local loopback-only HTTP hook bridge on 127.0.0.1 and watches local ~/.claude and ~/.codex session folders so permission and question prompts appear inside the island (inspect the port in Settings → Coding Agents). Inbox supports WinRT UserNotificationListener when packaged, plus a local loopback notification bridge for unpackaged builds and custom local alerts.",
  },
  {
    category: "Privacy & License",
    q: "Where is my data saved, and does Bezell make any network requests?",
    a: (
      <>
        All notes, clipboard history, notifications, pinned file paths, and
        settings are stored exclusively in{" "}
        <code className="rounded bg-paper-2 px-1.5 py-0.5 font-mono text-[12.5px] text-ink">
          %LOCALAPPDATA%\Bezell
        </code>{" "}
        (SQLite + JSON). The only outbound network calls are optional, keyless
        lookups when you use Weather (Open-Meteo) or Now Playing synced lyrics —
        never accounts, never analytics. See the full breakdown on our{" "}
        <Link
          href="/privacy"
          className="font-medium text-ink underline decoration-black/25 underline-offset-4 hover:decoration-black"
        >
          Privacy page
        </Link>
        .
      </>
    ),
  },
  {
    category: "Privacy & License",
    q: "Can I fork, re-host, or redistribute Bezell?",
    a: (
      <>
        You are welcome to inspect the source code, build Bezell locally for
        your own personal use, and submit Pull Requests to the official GitHub
        repository. Re-hosting the website or simulator, cloning/rebranding the
        app, redistributing binaries, or commercial use is not permitted without
        written permission. Read the full terms on{" "}
        <Link
          href="/terms"
          className="font-medium text-ink underline decoration-black/25 underline-offset-4 hover:decoration-black"
        >
          Terms &amp; License
        </Link>
        .
      </>
    ),
  },
];

const FIELD_CLASS =
  "w-full rounded-xl border border-rule bg-paper px-3.5 py-2.5 text-[14px] text-ink transition-colors placeholder:text-muted/70 focus:border-ink focus:bg-white focus:outline-none";

const FIELD_ERROR_CLASS =
  "w-full rounded-xl border border-[#c9342d] bg-[#fff8f8] px-3.5 py-2.5 text-[14px] text-ink transition-colors placeholder:text-muted/70 focus:border-[#c9342d] focus:bg-white focus:outline-none";

function WordCounter({
  count,
  min,
  max,
  optional = false,
}: {
  count: number;
  min: number;
  max: number;
  optional?: boolean;
}) {
  const isOver = count > max;
  const isNearLimit = !isOver && count >= Math.floor(max * 0.9);
  const tone = isOver
    ? "text-[#c9342d] font-semibold"
    : isNearLimit
      ? "text-[#9a6700] font-medium"
      : "text-muted";

  return (
    <span className={`font-mono text-[12px] tabular-nums ${tone}`}>
      {count} / {max} words
      {!optional && count > 0 && count < min ? ` (min ${min})` : ""}
    </span>
  );
}

export function SupportClient() {
  const formId = useId();
  const [faqCategory, setFaqCategory] = useState<FaqCategory>("All");
  const [openQuestion, setOpenQuestion] = useState<string | null>(
    FAQS[0]?.q ?? null,
  );

  const [category, setCategory] = useState<FeedbackCategoryId>("bug");
  const [drafts, setDrafts] = useState<FeedbackDraftMap>(() =>
    createInitialFeedbackDrafts(),
  );
  const [touched, setTouched] = useState<
    Record<FeedbackCategoryId, Partial<Record<keyof FeedbackValidationErrors, boolean>>>
  >({
    bug: {},
    feature: {},
    idea: {},
    question: {},
  });
  const [submittedResult, setSubmittedResult] = useState<{
    mode: "created" | "fallback";
    issueNumber?: number | null;
    issueUrl: string;
    notice?: string;
    payload: FormattedFeedbackPayload;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<{
    message: string;
    fallbackIssueUrl?: string;
  } | null>(null);
  const [honeypot, setHoneypot] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [copied, setCopied] = useState(false);
  const firstErrorRef = useRef<HTMLDivElement | null>(null);

  const filteredFaqs = useMemo(() => {
    if (faqCategory === "All") return FAQS;
    return FAQS.filter((item) => item.category === faqCategory);
  }, [faqCategory]);

  const activeMeta = getCategoryMeta(category);
  const activeDraft = drafts[category];
  const allErrors = useMemo(
    () => validateFeedbackDraft(category, drafts),
    [category, drafts],
  );
  const activeTouched = touched[category];

  const visibleErrors: FeedbackValidationErrors = {
    name: activeTouched.name ? allErrors.name : undefined,
    subject: activeTouched.subject ? allErrors.subject : undefined,
    message: activeTouched.message ? allErrors.message : undefined,
    expected: activeTouched.expected ? allErrors.expected : undefined,
  };

  function markTouched(field: keyof FeedbackValidationErrors) {
    setTouched((prev) => ({
      ...prev,
      [category]: {
        ...prev[category],
        [field]: true,
      },
    }));
  }

  function updateSharedName(value: string) {
    // Keep optional name/handle convenient across all 4 tabs
    setDrafts((prev) => ({
      bug: { ...prev.bug, name: value },
      feature: { ...prev.feature, name: value },
      idea: { ...prev.idea, name: value },
      question: { ...prev.question, name: value },
    }));
  }

  function updateBugField<K extends keyof FeedbackDraftMap["bug"]>(
    key: K,
    value: FeedbackDraftMap["bug"][K],
  ) {
    setDrafts((prev) => ({
      ...prev,
      bug: { ...prev.bug, [key]: value },
    }));
  }

  function updateFeatureField<K extends keyof FeedbackDraftMap["feature"]>(
    key: K,
    value: FeedbackDraftMap["feature"][K],
  ) {
    setDrafts((prev) => ({
      ...prev,
      feature: { ...prev.feature, [key]: value },
    }));
  }

  function updateIdeaField<K extends keyof FeedbackDraftMap["idea"]>(
    key: K,
    value: FeedbackDraftMap["idea"][K],
  ) {
    setDrafts((prev) => ({
      ...prev,
      idea: { ...prev.idea, [key]: value },
    }));
  }

  function updateQuestionField<K extends keyof FeedbackDraftMap["question"]>(
    key: K,
    value: FeedbackDraftMap["question"][K],
  ) {
    setDrafts((prev) => ({
      ...prev,
      question: { ...prev.question, [key]: value },
    }));
  }

  function updateActiveSubject(value: string) {
    setDrafts((prev) => ({
      ...prev,
      [category]: { ...prev[category], subject: value },
    }));
  }

  function updateActiveMessage(value: string) {
    setDrafts((prev) => ({
      ...prev,
      [category]: { ...prev[category], message: value },
    }));
  }

  function handleTabSwitch(nextCategory: FeedbackCategoryId) {
    setCategory(nextCategory);
    setSubmittedResult(null);
    setSubmitError(null);
    setCopied(false);
    if (TURNSTILE_SITE_KEY) {
      setTurnstileToken("");
      setTurnstileResetKey((k) => k + 1);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setTouched((prev) => ({
      ...prev,
      [category]: {
        name: true,
        subject: true,
        message: true,
        expected: true,
      },
    }));

    const errors = validateFeedbackDraft(category, drafts);
    if (Object.keys(errors).length > 0) {
      const firstKey = (["name", "subject", "message", "expected"] as const).find(
        (k) => Boolean(errors[k]),
      );
      if (firstKey) {
        const el = document.getElementById(`${formId}-${category}-${firstKey}`);
        el?.focus();
      } else {
        firstErrorRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
      return;
    }

    const payload = buildFeedbackPayload(category, drafts, GITHUB_ISSUES_NEW_URL);

    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setSubmitError({
        message: "Please complete the Cloudflare verification check before submitting.",
        fallbackIssueUrl: payload.githubIssueUrl,
      });
      return;
    }

    setSubmitting(true);
    setCopied(false);

    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          drafts,
          website: honeypot,
          turnstileToken,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        mode?: "created" | "fallback" | "accepted";
        issueNumber?: number | null;
        issueUrl?: string;
        notice?: string;
        error?: string;
        fallbackIssueUrl?: string;
        turnstileReset?: boolean;
      } | null;

      if (TURNSTILE_SITE_KEY && (data?.turnstileReset || res.ok)) {
        setTurnstileToken("");
        setTurnstileResetKey((k) => k + 1);
      }

      if (res.status === 429 || res.status === 400) {
        setSubmitError({
          message:
            data?.error ??
            "Could not submit your feedback right now. Please try again or post directly on GitHub.",
          fallbackIssueUrl: data?.fallbackIssueUrl ?? payload.githubIssueUrl,
        });
        return;
      }

      if (data?.mode === "created" && data.issueUrl) {
        setSubmittedResult({
          mode: "created",
          issueNumber: data.issueNumber ?? null,
          issueUrl: data.issueUrl,
          payload,
        });
        return;
      }

      if (data?.mode === "accepted") {
        setSubmittedResult({
          mode: "created",
          issueNumber: null,
          issueUrl: GITHUB_ISSUES_URL,
          payload,
        });
        return;
      }

      setSubmittedResult({
        mode: "fallback",
        issueUrl: data?.issueUrl ?? payload.githubIssueUrl,
        notice: data?.notice,
        payload,
      });
    } catch {
      setSubmittedResult({
        mode: "fallback",
        issueUrl: payload.githubIssueUrl,
        notice:
          "Network error reaching the submission service — you can still post your pre-filled report directly on GitHub below.",
        payload,
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyMarkdown() {
    if (!submittedResult) return;
    try {
      await navigator.clipboard.writeText(
        `${submittedResult.payload.title}\n\n${submittedResult.payload.markdown}`,
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  }

  function handleResetActiveTab() {
    const fresh = createInitialFeedbackDrafts();
    setDrafts((prev) => ({
      ...prev,
      [category]: {
        ...fresh[category],
        name: prev[category].name,
      },
    }));
    setTouched((prev) => ({
      ...prev,
      [category]: {},
    }));
    setSubmittedResult(null);
    setSubmitError(null);
    setCopied(false);
    if (TURNSTILE_SITE_KEY) {
      setTurnstileToken("");
      setTurnstileResetKey((k) => k + 1);
    }
  }

  const messageWordCount = countWords(activeDraft.message);
  const expectedWordCount = countWords(drafts.bug.expected);

  return (
    <div className="mx-auto max-w-[920px] px-4 py-10 sm:px-8 sm:py-12 lg:py-16">
      <p className="text-[13px] font-medium text-muted sm:text-[13.5px]">
        Support
      </p>
      <h1 className="mt-2 text-[32px] leading-[1.08] font-bold tracking-[-0.035em] text-ink sm:text-[44px] lg:text-[52px]">
        Questions &amp; feedback.
      </h1>
      <p className="mt-3 max-w-[640px] text-[15px] leading-relaxed text-ink-2 sm:mt-4 sm:text-[16.5px]">
        Answers about Bezell&apos;s widgets, privacy, and license — or prepare
        a validated bug report, feature request, idea, or question directly for
        GitHub Issues.
      </p>

      {/* FAQ Accordion */}
      <section id="faq" className="mt-8 scroll-mt-24 sm:mt-12">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center sm:gap-4">
          <h2 className="text-[19px] font-bold tracking-[-0.02em] text-ink sm:text-[20px]">
            Frequently asked questions
          </h2>

          <div
            role="tablist"
            aria-label="Filter FAQ by topic"
            className="ni-hscroll-strip ni-hscroll-fade -mx-1 flex flex-nowrap gap-1.5 overflow-x-auto px-1 pb-0.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
          >
            {FAQ_CATEGORIES.map((tab) => {
              const active = faqCategory === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setFaqCategory(tab);
                    const nextList =
                      tab === "All"
                        ? FAQS
                        : FAQS.filter((item) => item.category === tab);
                    const firstMatch = nextList[0];
                    if (
                      firstMatch &&
                      !nextList.some((item) => item.q === openQuestion)
                    ) {
                      setOpenQuestion(firstMatch.q);
                    }
                  }}
                  className={`ni-press shrink-0 rounded-full px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors ${
                    active
                      ? "bg-obsidian text-white"
                      : "bg-paper-2 text-ink-2 hover:bg-paper-3 hover:text-ink"
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 divide-y divide-rule border-t border-b border-rule sm:mt-5">
          {filteredFaqs.map((item, idx) => {
            const isOpen = openQuestion === item.q;
            const panelId = `${formId}-faq-panel-${idx}`;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenQuestion(isOpen ? null : item.q)}
                  className="flex w-full items-center justify-between gap-3 py-3.5 text-left sm:gap-4 sm:py-4"
                >
                  <span className="flex items-baseline gap-3 sm:gap-4">
                    <span className="font-mono text-[12px] text-muted tabular-nums">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="text-[14.5px] font-semibold text-ink sm:text-[15.5px]">
                      {item.q}
                    </span>
                  </span>
                  <ChevronDown
                    data-open={isOpen ? "true" : "false"}
                    className="ni-acc-chevron h-4 w-4 shrink-0 text-muted"
                  />
                </button>
                <div
                  id={panelId}
                  data-open={isOpen ? "true" : "false"}
                  className="ni-acc-panel"
                >
                  <div className="ni-acc-panel-inner">
                    <p className="pb-4 pl-6 text-[14px] leading-relaxed text-ink-2 sm:pb-5 sm:pl-9 sm:text-[14.5px]">
                      {item.a}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Category-Aware Feedback Form */}
      <section id="feedback" className="mt-11 scroll-mt-24 sm:mt-16">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-[19px] font-bold tracking-[-0.02em] text-ink sm:text-[20px]">
              Send feedback
            </h2>
            <p className="mt-1.5 text-[14px] text-muted sm:text-[14.5px]">
              Choose a category below — each tab adapts its fields and formats a
              clean report for GitHub Issues with zero third-party tracking.
            </p>
          </div>
          <a
            href={GITHUB_ISSUES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-medium text-ink-2 transition-colors hover:text-ink"
          >
            <span>Browse existing issues</span>
            <SquareArrowRightUpIcon className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="mt-5 rounded-[22px] border border-rule bg-white p-4 shadow-[var(--shadow-card)] sm:mt-6 sm:p-7">
          {/* Category Switcher with Gliding Active Capsule */}
          <LayoutGroup id="support-feedback-tabs">
            <div
              role="tablist"
              aria-label="Feedback category"
              className="ni-hscroll-strip ni-hscroll-fade -mx-1 flex flex-nowrap gap-2 overflow-x-auto border-b border-rule px-1 pb-4 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-5"
            >
              {FEEDBACK_CATEGORIES.map((cat) => {
                const isActive = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    id={`${formId}-tab-${cat.id}`}
                    aria-selected={isActive}
                    aria-controls={`${formId}-panel-${cat.id}`}
                    onClick={() => handleTabSwitch(cat.id)}
                    className={`relative shrink-0 rounded-full px-3.5 py-2 text-[12.5px] font-medium whitespace-nowrap transition-colors sm:px-4 sm:text-[13px] ${
                      isActive
                        ? "text-white"
                        : "bg-paper-2 text-ink-2 hover:bg-paper-3 hover:text-ink"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="support-feedback-active-pill"
                        transition={{
                          type: "spring",
                          stiffness: 460,
                          damping: 36,
                        }}
                        className="absolute inset-0 rounded-full bg-obsidian"
                      />
                    )}
                    <span className="relative z-10">{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </LayoutGroup>

          {/* Animated In-Place Form or Confirmation Panel */}
          {submittedResult ? (
            <motion.div
              key={`submitted-${category}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="mt-6 space-y-5"
            >
                <div className="flex items-start gap-3 rounded-2xl border border-[#1a7f37]/25 bg-[#1a7f37]/5 p-4 text-[14px] text-ink">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#1a7f37]" />
                  <div>
                    <p className="font-semibold text-ink">
                      {submittedResult.mode === "created"
                        ? submittedResult.issueNumber
                          ? `Submitted to GitHub Issues as #${submittedResult.issueNumber}.`
                          : `Your ${activeMeta.label.toLowerCase()} has been submitted.`
                        : `Your ${activeMeta.label.toLowerCase()} is formatted and ready.`}
                    </p>
                    <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2">
                      {submittedResult.mode === "created"
                        ? "Thank you — your report is live on GitHub Issues so you can track progress or add screenshots anytime."
                        : submittedResult.notice ??
                          "Open it pre-filled on GitHub Issues to submit, or copy the Markdown report if you prefer not to use a GitHub account."}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-rule bg-paper p-4">
                  <div className="flex items-center justify-between gap-2 border-b border-rule pb-2.5 text-[12.5px]">
                    <span className="font-semibold text-ink">
                      {submittedResult.payload.title}
                    </span>
                    <span className="rounded-full bg-paper-2 px-2.5 py-0.5 font-mono text-[11.5px] text-ink-2">
                      label: {submittedResult.payload.label}
                    </span>
                  </div>
                  <pre className="mt-3 max-h-[240px] overflow-auto whitespace-pre-wrap font-mono text-[12.5px] leading-relaxed text-ink-2">
                    {submittedResult.payload.markdown}
                  </pre>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={submittedResult.issueUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ni-press inline-flex h-11 items-center gap-2 rounded-full bg-obsidian px-6 text-[14px] font-semibold text-white hover:bg-[#22242b]"
                  >
                    <span>
                      {submittedResult.mode === "created"
                        ? submittedResult.issueNumber
                          ? `View Issue #${submittedResult.issueNumber} on GitHub`
                          : "View on GitHub Issues"
                        : "Open pre-filled GitHub Issue"}
                    </span>
                    <SquareArrowRightUpIcon className="h-4 w-4" />
                  </a>

                  <button
                    type="button"
                    onClick={handleCopyMarkdown}
                    className="ni-press inline-flex h-11 items-center gap-2 rounded-full border border-rule bg-white px-5 text-[13.5px] font-semibold text-ink hover:border-[#c4c7d0] hover:bg-paper"
                  >
                    <CopyIcon className="h-4 w-4 text-ink-2" />
                    <span>{copied ? "Copied report!" : "Copy formatted report"}</span>
                  </button>

                  {submittedResult.mode === "fallback" && (
                    <button
                      type="button"
                      onClick={() => setSubmittedResult(null)}
                      className="text-[13.5px] font-medium text-muted underline decoration-black/20 underline-offset-4 hover:text-ink"
                    >
                      Edit draft
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleResetActiveTab}
                    className="text-[13.5px] font-medium text-muted underline decoration-black/20 underline-offset-4 hover:text-ink"
                  >
                    {submittedResult.mode === "created" ? "Send another" : "Start fresh"}
                  </button>
                </div>
              </motion.div>
            ) : (
              <form
                id={`${formId}-panel-${category}`}
                role="tabpanel"
                aria-labelledby={`${formId}-tab-${category}`}
                noValidate
                onSubmit={handleSubmit}
                className="mt-6 space-y-5"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`fields-${category}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-5"
                  >
                {/* Hidden honeypot field for automated spam bots */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0"
                >
                  <label htmlFor={`${formId}-website`}>Website</label>
                  <input
                    id={`${formId}-website`}
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </div>
                <div ref={firstErrorRef} className="grid gap-4 sm:grid-cols-2">
                  {/* Optional Name / Handle */}
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor={`${formId}-${category}-name`}
                      className="text-[13px] font-medium text-ink"
                    >
                      Name or GitHub handle{" "}
                      <span className="font-normal text-muted">(optional)</span>
                    </label>
                    <input
                      id={`${formId}-${category}-name`}
                      type="text"
                      value={activeDraft.name}
                      onChange={(e) => updateSharedName(e.target.value)}
                      onBlur={() => markTouched("name")}
                      placeholder="Your name or @handle"
                      maxLength={60}
                      aria-invalid={Boolean(visibleErrors.name)}
                      aria-describedby={
                        visibleErrors.name
                          ? `${formId}-${category}-name-error`
                          : undefined
                      }
                      className={
                        visibleErrors.name ? FIELD_ERROR_CLASS : FIELD_CLASS
                      }
                    />
                    {visibleErrors.name && (
                      <p
                        id={`${formId}-${category}-name-error`}
                        role="alert"
                        className="flex items-center gap-1.5 text-[12.5px] text-[#c9342d]"
                      >
                        <DangerCircleIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>{visibleErrors.name}</span>
                      </p>
                    )}
                  </div>

                  {/* Required Summary */}
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor={`${formId}-${category}-subject`}
                      className="text-[13px] font-medium text-ink"
                    >
                      Summary <span className="text-[#c9342d]">*</span>
                    </label>
                    <input
                      id={`${formId}-${category}-subject`}
                      type="text"
                      required
                      value={activeDraft.subject}
                      onChange={(e) => updateActiveSubject(e.target.value)}
                      onBlur={() => markTouched("subject")}
                      placeholder={activeMeta.subjectPlaceholder}
                      maxLength={120}
                      aria-invalid={Boolean(visibleErrors.subject)}
                      aria-describedby={
                        visibleErrors.subject
                          ? `${formId}-${category}-subject-error`
                          : undefined
                      }
                      className={
                        visibleErrors.subject ? FIELD_ERROR_CLASS : FIELD_CLASS
                      }
                    />
                    {visibleErrors.subject && (
                      <p
                        id={`${formId}-${category}-subject-error`}
                        role="alert"
                        className="flex items-center gap-1.5 text-[12.5px] text-[#c9342d]"
                      >
                        <DangerCircleIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>{visibleErrors.subject}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Category-Specific Metadata Controls */}
                {category === "bug" && (
                  <div className="grid gap-4 sm:grid-cols-3">
                    <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink">
                      Affected area
                      <select
                        value={drafts.bug.area}
                        onChange={(e) => updateBugField("area", e.target.value)}
                        className={FIELD_CLASS}
                      >
                        {BUG_AREAS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink">
                      Windows version
                      <select
                        value={drafts.bug.windowsVersion}
                        onChange={(e) =>
                          updateBugField("windowsVersion", e.target.value)
                        }
                        className={FIELD_CLASS}
                      >
                        {WINDOWS_VERSIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink">
                      Severity
                      <select
                        value={drafts.bug.severity}
                        onChange={(e) =>
                          updateBugField("severity", e.target.value)
                        }
                        className={FIELD_CLASS}
                      >
                        {BUG_SEVERITIES.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}

                {category === "feature" && (
                  <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink">
                    Target area
                    <select
                      value={drafts.feature.targetArea}
                      onChange={(e) =>
                        updateFeatureField("targetArea", e.target.value)
                      }
                      className={FIELD_CLASS}
                    >
                      {FEATURE_AREAS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {category === "idea" && (
                  <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink">
                    Category
                    <select
                      value={drafts.idea.theme}
                      onChange={(e) => updateIdeaField("theme", e.target.value)}
                      className={FIELD_CLASS}
                    >
                      {IDEA_THEMES.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {category === "question" && (
                  <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink">
                    Topic
                    <select
                      value={drafts.question.topic}
                      onChange={(e) =>
                        updateQuestionField("topic", e.target.value)
                      }
                      className={FIELD_CLASS}
                    >
                      {QUESTION_TOPICS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {/* Main Message Field with 500-Word Live Counter & Anti-Gibberish */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <label
                      htmlFor={`${formId}-${category}-message`}
                      className="text-[13px] font-medium text-ink"
                    >
                      {activeMeta.messageLabel}{" "}
                      <span className="text-[#c9342d]">*</span>
                    </label>
                    <WordCounter
                      count={messageWordCount}
                      min={activeMeta.minMessageWords}
                      max={MAX_FEEDBACK_WORDS}
                    />
                  </div>
                  <textarea
                    id={`${formId}-${category}-message`}
                    required
                    rows={category === "bug" ? 5 : 4}
                    value={activeDraft.message}
                    onChange={(e) => updateActiveMessage(e.target.value)}
                    onBlur={() => markTouched("message")}
                    placeholder={activeMeta.messagePlaceholder}
                    aria-invalid={Boolean(visibleErrors.message)}
                    aria-describedby={
                      visibleErrors.message
                        ? `${formId}-${category}-message-error`
                        : `${formId}-${category}-message-hint`
                    }
                    className={
                      visibleErrors.message ? FIELD_ERROR_CLASS : FIELD_CLASS
                    }
                  />
                  {visibleErrors.message ? (
                    <p
                      id={`${formId}-${category}-message-error`}
                      role="alert"
                      className="flex items-center gap-1.5 text-[12.5px] text-[#c9342d]"
                    >
                      <DangerCircleIcon className="h-3.5 w-3.5 shrink-0" />
                      <span>{visibleErrors.message}</span>
                    </p>
                  ) : (
                    <p
                      id={`${formId}-${category}-message-hint`}
                      className="text-[12px] text-muted"
                    >
                      Write {activeMeta.minMessageWords}–{MAX_FEEDBACK_WORDS}{" "}
                      words in clear sentences. Technical terms like WinRT,
                      WASAPI, or %LOCALAPPDATA% are supported.
                    </p>
                  )}
                </div>

                {/* Bug-Only Optional Expected Behavior */}
                {category === "bug" && (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <label
                        htmlFor={`${formId}-bug-expected`}
                        className="text-[13px] font-medium text-ink"
                      >
                        Expected behavior{" "}
                        <span className="font-normal text-muted">
                          (optional)
                        </span>
                      </label>
                      <WordCounter
                        count={expectedWordCount}
                        min={3}
                        max={MAX_EXPECTED_WORDS}
                        optional
                      />
                    </div>
                    <textarea
                      id={`${formId}-bug-expected`}
                      rows={2}
                      value={drafts.bug.expected}
                      onChange={(e) =>
                        updateBugField("expected", e.target.value)
                      }
                      onBlur={() => markTouched("expected")}
                      placeholder="What did you expect to happen instead?"
                      aria-invalid={Boolean(visibleErrors.expected)}
                      aria-describedby={
                        visibleErrors.expected
                          ? `${formId}-bug-expected-error`
                          : undefined
                      }
                      className={
                        visibleErrors.expected ? FIELD_ERROR_CLASS : FIELD_CLASS
                      }
                    />
                    {visibleErrors.expected && (
                      <p
                        id={`${formId}-bug-expected-error`}
                        role="alert"
                        className="flex items-center gap-1.5 text-[12.5px] text-[#c9342d]"
                      >
                        <DangerCircleIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>{visibleErrors.expected}</span>
                      </p>
                    )}
                  </div>
                )}
                  </motion.div>
                </AnimatePresence>

                {TURNSTILE_SITE_KEY && (
                  <div className="pt-1">
                    <TurnstileWidget
                      siteKey={TURNSTILE_SITE_KEY}
                      resetKey={turnstileResetKey}
                      onVerify={(token) => {
                        setTurnstileToken(token);
                        setSubmitError((prev) =>
                          prev?.message.includes("Cloudflare") ? null : prev,
                        );
                      }}
                      onExpire={() => setTurnstileToken("")}
                      onError={() => {
                        setTurnstileToken("");
                        setSubmitError({
                          message:
                            "Could not load the Cloudflare verification check. You can reload or open your report directly on GitHub.",
                          fallbackIssueUrl: buildFeedbackPayload(
                            category,
                            drafts,
                            GITHUB_ISSUES_NEW_URL,
                          ).githubIssueUrl,
                        });
                      }}
                    />
                  </div>
                )}

                {submitError && (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#c9342d]/30 bg-[#fff8f8] px-4 py-3 text-[13px] text-[#a3221c]"
                  >
                    <span className="flex items-center gap-2">
                      <DangerCircleIcon className="h-4 w-4 shrink-0" />
                      <span>{submitError.message}</span>
                    </span>
                    {submitError.fallbackIssueUrl && (
                      <a
                        href={submitError.fallbackIssueUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-ink underline underline-offset-4"
                      >
                        <span>Open on GitHub</span>
                        <SquareArrowRightUpIcon className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="ni-press inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-obsidian px-6 text-[14px] font-semibold text-white hover:bg-[#22242b] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                    >
                      <span>
                        {submitting ? "Submitting..." : activeMeta.submitLabel}
                      </span>
                    </button>

                    <a
                      href={
                        buildFeedbackPayload(
                          category,
                          drafts,
                          GITHUB_ISSUES_NEW_URL,
                        ).githubIssueUrl
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[13px] font-medium text-muted underline decoration-black/20 underline-offset-4 transition-colors hover:text-ink"
                    >
                      <span>or open directly on GitHub</span>
                      <SquareArrowRightUpIcon className="h-3.5 w-3.5" />
                    </a>
                  </div>

                  <p className="text-[12.5px] text-muted">
                    Posts directly to public GitHub Issues — no GitHub account
                    required.
                  </p>
                </div>
              </form>
            )}
        </div>
      </section>
    </div>
  );
}
