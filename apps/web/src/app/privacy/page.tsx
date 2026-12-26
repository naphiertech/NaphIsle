import type { Metadata } from "next";
import Link from "next/link";
import {
  CREATOR_WEBSITE_URL,
  GITHUB_REPO_URL,
  LEGAL_LAST_UPDATED,
  SITE_URL,
} from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How Bezell handles your data on Windows and on the web — 100% local SQLite storage, zero accounts, zero telemetry, and transparent optional network lookups.",
  alternates: {
    canonical: "/privacy",
  },
};

const OS_SIGNALS = [
  {
    signal: "Camera & Microphone status",
    why: "Reads Windows' local CapabilityAccessManager registry state and active call window titles (e.g., Google Meet, Zoom) to show live privacy dots and app names.",
    never: "Never opens, captures, records, or streams audio or video.",
  },
  {
    signal: "Media & Audio (WinRT SMTC / WASAPI)",
    why: "Powers Now Playing controls, Cross-Source Media Switching, and per-app Volume Mixer sliders.",
    never: "Never records system audio or uploads listening history.",
  },
  {
    signal: "Clipboard listener",
    why: "Stores searchable clipboard history locally in SQLite (pausable anytime from Settings or the system tray).",
    never: "Never transmits clipboard text or images off your PC.",
  },
  {
    signal: "Notifications (WinRT / loopback)",
    why: "Populates the Inbox widget and closed-pill peek notifications when enabled.",
    never: "Never uploads, indexes remotely, or shares notification contents.",
  },
  {
    signal: "Global toggle shortcut (Win32 RegisterHotKey)",
    why: "Registers only your single configured toggle shortcut (default Alt+Shift+N) to expand or collapse the island.",
    never: "Never installs a keylogger or reads general typing.",
  },
  {
    signal: "Files shelf (Windows OLE Drag & Drop)",
    why: "Pins lightweight local file path references so you can drag files into or out of the island.",
    never: "Never copies, uploads, or scans your file contents.",
  },
] as const;

export default function PrivacyPage() {
  const siteHost = SITE_URL.replace(/^https?:\/\//, "");

  return (
    <div className="mx-auto max-w-[840px] px-4 py-10 sm:px-8 sm:py-12 lg:py-16">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-muted sm:text-[13.5px]">
          Privacy Policy
        </p>
        <p className="font-mono text-[12px] text-muted">
          Last updated: {LEGAL_LAST_UPDATED}
        </p>
      </div>

      <h1 className="mt-2 text-[32px] leading-[1.08] font-bold tracking-[-0.035em] text-ink sm:text-[44px] lg:text-[52px]">
        Your PC stays yours.
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-ink-2 sm:mt-4 sm:text-[17px]">
        Bezell is built local-first in Rust with no accounts, no analytics,
        and no cloud database. Every claim below can be verified directly in the{" "}
        <a
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-ink underline decoration-black/25 underline-offset-4 hover:decoration-black"
        >
          public source repository
        </a>
        .
      </p>

      {/* At-a-glance summary strip */}
      <div className="mt-7 grid gap-3 sm:mt-10 sm:grid-cols-3 sm:gap-4">
        {[
          {
            title: "Zero accounts",
            body: "No sign-up, no license server, and no hardware ID checks.",
          },
          {
            title: "Zero telemetry",
            body: "No usage tracking, crash pings, ad pixels, or analytics cookies.",
          },
          {
            title: "Local SQLite only",
            body: "Notes, clipboard, inbox, and settings stay inside %LOCALAPPDATA%\\Bezell.",
          },
        ].map((card) => (
          <div
            key={card.title}
            className="rounded-2xl border border-rule bg-white p-4 shadow-[var(--shadow-xs)] sm:p-5"
          >
            <h2 className="text-[15px] font-bold tracking-[-0.015em] text-ink">
              {card.title}
            </h2>
            <p className="mt-1.5 break-words text-[13.5px] leading-relaxed text-ink-2">
              {card.body}
            </p>
          </div>
        ))}
      </div>

      {/* 1. Local storage */}
      <section className="mt-9 space-y-3.5 sm:mt-12 sm:space-y-4">
        <h2 className="text-[19px] font-bold tracking-[-0.02em] text-ink sm:text-[22px]">
          1. Desktop app — what stays 100% local
        </h2>
        <p className="text-[14.5px] leading-relaxed text-ink-2 sm:text-[15px]">
          All personal data generated or displayed by Bezell is saved solely
          inside your Windows user profile folder at{" "}
          <code className="break-all rounded bg-paper-2 px-1.5 py-0.5 font-mono text-[12.5px] text-ink sm:text-[13px]">
            %LOCALAPPDATA%\Bezell
          </code>{" "}
          (specifically{" "}
          <code className="rounded bg-paper-2 px-1.5 py-0.5 font-mono text-[13px] text-ink">
            bezell.db
          </code>{" "}
          and{" "}
          <code className="rounded bg-paper-2 px-1.5 py-0.5 font-mono text-[13px] text-ink">
            settings.json
          </code>
          ):
        </p>
        <ul className="list-disc space-y-2.5 pl-5 text-[15px] leading-relaxed text-ink-2">
          <li>Notes, checklists, Focus Timer sessions, and custom colors.</li>
          <li>Clipboard history items and Inbox notification history.</li>
          <li>
            Pinned Files shelf entries (stored as lightweight local file paths —
            actual files are never duplicated or uploaded).
          </li>
          <li>
            Local SQLite caches for synced lyrics and weather forecasts so
            repeated views require zero network traffic.
          </li>
        </ul>
      </section>

      {/* 2. Optional keyless network requests */}
      <section className="mt-9 space-y-3.5 border-t border-rule pt-8 sm:mt-12 sm:space-y-4 sm:pt-10">
        <h2 className="text-[19px] font-bold tracking-[-0.02em] text-ink sm:text-[22px]">
          2. Desktop app — optional keyless network requests
        </h2>
        <p className="text-[15px] leading-relaxed text-ink-2">
          Bezell runs with zero background telemetry or license checks. The
          only outbound network calls Bezell makes are explicit, optional,
          keyless lookups for three opt-in features:
        </p>
        <div className="space-y-3">
          <div className="rounded-2xl border border-rule bg-white p-5">
            <h3 className="text-[15px] font-semibold text-ink">
              Weather widget (Open-Meteo)
            </h3>
            <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">
              When you configure a city in Weather or enable the Weather idle
              slot, Bezell queries the keyless Open-Meteo API for current
              conditions and a 5-hour forecast (cached locally for 15 minutes).
              An IP-based approximate city lookup is triggered{" "}
              <strong className="font-semibold text-ink">only</strong> when you
              manually click <em>Detect City</em>.
            </p>
          </div>

          <div className="rounded-2xl border border-rule bg-white p-5">
            <h3 className="text-[15px] font-semibold text-ink">
              Now Playing synced lyrics (LRCLIB / YouTube Music / lyrics.ovh)
            </h3>
            <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">
              When Now Playing detects an active media track and lyrics aren&apos;t
              cached yet, Bezell sends only the track title, artist, and
              duration to public keyless lyrics providers and caches the result
              in your local SQLite database.
            </p>
          </div>

          <div className="rounded-2xl border border-rule bg-white p-5">
            <h3 className="text-[15px] font-semibold text-ink">
              On-demand update check (GitHub Releases)
            </h3>
            <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">
              Only when you explicitly click <em>Check for Updates</em> in the
              system tray or <em>Settings → Privacy &amp; Data</em>, Bezell
              performs a single read-only request to GitHub&apos;s public
              Releases API to compare the latest version tag. No automatic
              background update checks run on startup or timers.
            </p>
          </div>

          <div className="rounded-2xl border border-rule bg-white p-5">
            <h3 className="text-[15px] font-semibold text-ink">
              Coding Agents &amp; Notification Bridge (local loopback only)
            </h3>
            <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">
              The local hook bridge binds exclusively to{" "}
              <code className="rounded bg-paper-2 px-1.5 py-0.5 font-mono text-[13px] text-ink">
                127.0.0.1
              </code>{" "}
              so tools like Claude Code or Codex on your own machine can push
              prompts to the island without touching your local network or the
              internet.
            </p>
          </div>
        </div>
      </section>

      {/* 3. Windows permissions & OS signals */}
      <section className="mt-9 space-y-3.5 border-t border-rule pt-8 sm:mt-12 sm:space-y-4 sm:pt-10">
        <h2 className="text-[19px] font-bold tracking-[-0.02em] text-ink sm:text-[22px]">
          3. Windows permissions &amp; OS signals
        </h2>
        <p className="text-[15px] leading-relaxed text-ink-2">
          Here is every Windows subsystem Bezell reads locally — and the hard
          boundaries it never crosses:
        </p>

        <div className="overflow-hidden rounded-2xl border border-rule bg-white">
          <div className="divide-y divide-rule">
            {OS_SIGNALS.map((row) => (
              <div
                key={row.signal}
                className="grid gap-2 p-5 sm:grid-cols-12 sm:gap-4"
              >
                <div className="text-[14px] font-semibold text-ink sm:col-span-4">
                  {row.signal}
                </div>
                <div className="space-y-1.5 text-[13.5px] leading-relaxed text-ink-2 sm:col-span-8">
                  <p>{row.why}</p>
                  <p className="font-medium text-ink">{row.never}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Website privacy */}
      <section className="mt-9 space-y-3.5 border-t border-rule pt-8 sm:mt-12 sm:space-y-4 sm:pt-10">
        <h2 className="text-[19px] font-bold tracking-[-0.02em] text-ink sm:text-[22px]">
          4. Website privacy ({siteHost})
        </h2>
        <ul className="list-disc space-y-2.5 pl-5 text-[15px] leading-relaxed text-ink-2">
          <li>
            This website sets{" "}
            <strong className="font-semibold text-ink">
              no advertising cookies, no cross-site trackers, and no analytics
              scripts
            </strong>
            . The interactive laptop simulator runs entirely in your browser
            using local mock data.
          </li>
          <li>
            The{" "}
            <Link
              href="/support#feedback"
              className="font-medium text-ink underline decoration-black/25 underline-offset-4 hover:decoration-black"
            >
              Support feedback form
            </Link>{" "}
            validates your report and submits only the fields you enter through
            our server route to create a public GitHub Issue on{" "}
            <code className="rounded bg-paper-2 px-1.5 py-0.5 font-mono text-[13px] text-ink">
              naphiertech/Bezell
            </code>{" "}
            (governed by GitHub&apos;s Privacy Statement). To block automated
            spam without invasive puzzles, the Support page loads Cloudflare
            Turnstile strictly on the feedback form (never site-wide). Your IP
            address is used transiently in memory for spam rate-limiting (3
            submissions per 15 minutes) and Cloudflare Turnstile verification,
            and is never stored in a database.
          </li>
          <li>
            Standard web-server access logs (such as IP address and requested
            path) may be processed temporarily by the hosting provider solely to
            deliver pages and defend against abuse.
          </li>
        </ul>
      </section>

      {/* 5. Deletion & contact */}
      <section className="mt-9 space-y-3.5 border-t border-rule pt-8 sm:mt-12 sm:space-y-4 sm:pt-10">
        <h2 className="text-[19px] font-bold tracking-[-0.02em] text-ink sm:text-[22px]">
          5. Data deletion &amp; contact
        </h2>
        <p className="text-[15px] leading-relaxed text-ink-2">
          You can clear clipboard items, notifications, notes, pinned files, or
          reset settings directly inside Bezell (<em>Settings → Privacy &amp;
          Data</em>), or delete{" "}
          <code className="rounded bg-paper-2 px-1.5 py-0.5 font-mono text-[13px] text-ink">
            %LOCALAPPDATA%\Bezell
          </code>{" "}
          at any time to permanently erase all local data.
        </p>
        <p className="text-[15px] leading-relaxed text-ink-2">
          Questions about privacy or security? Open a question on{" "}
          <Link
            href="/support#feedback"
            className="font-medium text-ink underline decoration-black/25 underline-offset-4 hover:decoration-black"
          >
            Support
          </Link>
          , review our{" "}
          <Link
            href="/terms"
            className="font-medium text-ink underline decoration-black/25 underline-offset-4 hover:decoration-black"
          >
            Terms &amp; License
          </Link>
          , or reach Naphier Awalie via{" "}
          <a
            href={CREATOR_WEBSITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-ink underline decoration-black/25 underline-offset-4 hover:decoration-black"
          >
            naphierawalie.tech
          </a>
          .
        </p>
      </section>
    </div>
  );
}
