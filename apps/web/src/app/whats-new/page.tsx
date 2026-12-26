import type { Metadata } from "next";
import Link from "next/link";
import {
  DownloadMinimalisticIcon as Download,
  SquareArrowRightUpIcon,
} from "@solar-icons/react/bold-duotone";
import { getReleaseAssets } from "@/lib/release";
import {
  GITHUB_RELEASES_URL,
  GITHUB_REPO_URL,
  PUBLISHED_RELEASE_DATE,
  PUBLISHED_RELEASE_VERSION,
} from "@/lib/site";

export const metadata: Metadata = {
  title: "What's new",
  description:
    "Release history and Windows installer highlights for NaphIsle.",
  alternates: {
    canonical: "/whats-new",
  },
};

const INITIAL_RELEASE_HIGHLIGHTS = [
  "Liquid-form Dynamic Island shell with 360Hz+ VSync springs, crisp fractional-DPI rendering, concave SVG notch ears, Floating pill mode, 4-edge docking, and live display/DPI re-anchoring.",
  "Customizable idle closed-pill slots (Clock, Date, Weather, Battery, Pinned Files, Unread Inbox, CPU / RAM, or blank stealth mode) with smart auto-sizing and direct click-to-widget routing.",
  "12 native local-first widgets: Clock, Now Playing with Cross-Source Media Switching & synced lyrics, Focus Timer (Pomodoro, Zen ambient noise + screen dim overlay, Timer, Stopwatch), Notes, Inbox, Clipboard history, Volume Mixer, Quick Controls & Color Eyedropper, Keyless Weather, System Vitals, Coding Agents bridge, and bidirectional drag-and-drop Files shelf.",
  "Tiered auto-hide & live event peeking (Maximized vs. Fullscreen + Focus Assist), Windows Live HUDs (Power, Bluetooth battery, Brightness, Caps/Num Lock), real-time Camera/Mic privacy alerts with browser call-site detection, global toggle shortcut (Alt+Shift+N), and an expanded live-synced Windows system tray menu.",
];

export default function WhatsNewPage() {
  const release = getReleaseAssets(PUBLISHED_RELEASE_VERSION, GITHUB_REPO_URL);

  const releases = [
    {
      badge: release.published ? release.tag : "First Release · Coming Soon",
      date: release.published ? PUBLISHED_RELEASE_DATE : "Windows 10 & 11",
      headline: "NaphIsle — Liquid Dynamic Island for Windows",
      highlights: INITIAL_RELEASE_HIGHLIGHTS,
      releaseUrl: release.published ? release.releaseUrl : null,
      tag: release.published ? release.tag : null,
    },
  ];

  return (
    <div className="mx-auto max-w-[880px] px-4 py-16 sm:px-8">
      <p className="text-[13.5px] font-medium text-muted">Changelog</p>
      <h1 className="mt-2 text-[40px] leading-[1.08] font-bold tracking-[-0.035em] text-ink sm:text-[52px]">
        What&apos;s new.
      </h1>
      <p className="mt-4 text-[17px] text-ink-2">
        {release.published ? (
          <>
            Official versioned releases for NaphIsle on Windows —{" "}
            <a
              href={GITHUB_RELEASES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-ink underline decoration-black/25 underline-offset-4 hover:decoration-black"
            >
              <span>browse all releases on GitHub</span>
              <SquareArrowRightUpIcon className="h-3.5 w-3.5" />
            </a>
            .
          </>
        ) : (
          <>
            Release history for NaphIsle on Windows. Official versioned builds
            will start with the first Windows installer release —{" "}
            <a
              href={GITHUB_RELEASES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-ink underline decoration-black/25 underline-offset-4 hover:decoration-black"
            >
              <span>follow releases on GitHub</span>
              <SquareArrowRightUpIcon className="h-3.5 w-3.5" />
            </a>
            .
          </>
        )}
      </p>

      <div className="mt-12 space-y-8">
        {releases.map((rel) => (
          <article
            key={rel.badge}
            className="rounded-[20px] border border-rule bg-white p-7 shadow-[var(--shadow-card)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-obsidian px-3 py-0.5 font-mono text-[12.5px] font-semibold text-white">
                {rel.badge}
              </span>
              <span className="text-[13px] text-muted">{rel.date}</span>
            </div>
            <h2 className="mt-4 text-[22px] font-bold tracking-[-0.025em] text-ink">
              {rel.headline}
            </h2>
            <ul className="mt-4 space-y-3 text-[15px] leading-relaxed text-ink-2">
              {rel.highlights.map((item) => (
                <li key={item} className="flex gap-2.5">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ink" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            {rel.releaseUrl && rel.tag && (
              <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-rule pt-5">
                <Link
                  href="/download"
                  className="ni-press inline-flex h-10 items-center justify-center gap-2 rounded-full bg-obsidian px-4 text-[13.5px] font-semibold text-white hover:bg-[#22242b]"
                >
                  <Download className="h-4 w-4" />
                  Download {rel.tag}
                </Link>
                <a
                  href={rel.releaseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[13.5px] font-medium text-ink-2 transition-colors hover:text-ink"
                >
                  <span>View {rel.tag} on GitHub</span>
                  <SquareArrowRightUpIcon className="h-3.5 w-3.5" />
                </a>
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
