import type { Metadata } from "next";
import Link from "next/link";
import { SquareArrowRightUpIcon } from "@solar-icons/react/bold-duotone";
import { fetchPublishedGitHubReleases } from "@/lib/github-releases";
import { getReleaseAssets } from "@/lib/release";
import {
  GITHUB_OWNER,
  GITHUB_RELEASES_URL,
  GITHUB_REPO,
  GITHUB_REPO_URL,
  PUBLISHED_RELEASE_DATE,
  PUBLISHED_RELEASE_VERSION,
} from "@/lib/site";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "What's new",
  description:
    "Release history and Windows installer highlights for Bezell.",
  alternates: {
    canonical: "/whats-new",
  },
};

const LAUNCH_HIGHLIGHTS = [
  "Liquid-form Dynamic Island shell with 360Hz+ VSync springs, crisp fractional-DPI rendering, concave SVG notch ears, Floating pill mode, 4-edge docking, and live display/DPI re-anchoring.",
  "Customizable idle closed-pill slots (Clock, Date, Weather, Battery, Pinned Files, Unread Inbox, CPU / RAM, or blank stealth mode) with smart auto-sizing and direct click-to-widget routing.",
  "12 native local-first widgets: Clock, Now Playing with Cross-Source Media Switching & synced lyrics, Focus Timer (Pomodoro, Zen ambient noise + screen dim overlay, Timer, Stopwatch), Notes, Inbox, Clipboard history, Volume Mixer, Quick Controls & Color Eyedropper, Keyless Weather, System Vitals, Coding Agents bridge, and bidirectional drag-and-drop Files shelf.",
  "Tiered auto-hide & live event peeking (Maximized vs. Fullscreen + Focus Assist), Windows Live HUDs (Power, Bluetooth battery, Brightness, Caps/Num Lock), real-time Camera/Mic privacy alerts with browser call-site detection, global toggle shortcut (Alt+Shift+N), and an expanded live-synced Windows system tray menu.",
];

interface ChangelogEntry {
  badge: string;
  date: string;
  headline: string;
  highlights: string[];
  releaseUrl?: string;
}

export default async function WhatsNewPage() {
  const liveReleases = await fetchPublishedGitHubReleases({
    owner: GITHUB_OWNER,
    repo: GITHUB_REPO,
    repoUrl: GITHUB_REPO_URL,
    revalidateSeconds: 300,
  });

  const fallbackRelease = getReleaseAssets(
    PUBLISHED_RELEASE_VERSION,
    GITHUB_REPO_URL,
  );

  const entries: ChangelogEntry[] =
    liveReleases.length > 0
      ? liveReleases.map((rel) => ({
          badge: rel.tag,
          date: rel.publishedDate,
          headline:
            rel.tag === "v1.0.0"
              ? "Bezell — Liquid Dynamic Island for Windows"
              : rel.headline,
          highlights:
            rel.highlights.length > 0 ? rel.highlights : LAUNCH_HIGHLIGHTS,
          releaseUrl: rel.releaseUrl,
        }))
      : [
          {
            badge: fallbackRelease.published
              ? fallbackRelease.tag
              : "First Release · Coming Soon",
            date: fallbackRelease.published
              ? PUBLISHED_RELEASE_DATE
              : "Windows 10 & 11",
            headline: "Bezell — Liquid Dynamic Island for Windows",
            highlights: LAUNCH_HIGHLIGHTS,
            releaseUrl: fallbackRelease.published
              ? fallbackRelease.releaseUrl
              : undefined,
          },
        ];

  const hasPublished = liveReleases.length > 0 || fallbackRelease.published;

  return (
    <div className="mx-auto max-w-[880px] px-4 py-10 sm:px-8 sm:py-12 lg:py-16">
      <p className="text-[13px] font-medium text-muted sm:text-[13.5px]">
        Changelog
      </p>
      <h1 className="mt-2 text-[32px] leading-[1.08] font-bold tracking-[-0.035em] text-ink sm:text-[44px] lg:text-[52px]">
        What&apos;s new.
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-ink-2 sm:mt-4 sm:text-[17px]">
        {hasPublished
          ? "Official Windows release history for Bezell, synced automatically from GitHub — "
          : "Release history for Bezell on Windows. Official versioned builds will start with the first Windows installer release — "}
        <a
          href={GITHUB_RELEASES_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-medium text-ink underline decoration-black/25 underline-offset-4 hover:decoration-black"
        >
          <span>
            {hasPublished
              ? "view all releases on GitHub"
              : "follow releases on GitHub"}
          </span>
          <SquareArrowRightUpIcon className="h-3.5 w-3.5" />
        </a>
        .
      </p>

      <div className="mt-8 space-y-5 sm:mt-12 sm:space-y-8">
        {entries.map((entry, idx) => (
          <article
            key={entry.badge}
            className="rounded-[20px] border border-rule bg-white p-5 shadow-[var(--shadow-card)] sm:p-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-obsidian px-3 py-0.5 font-mono text-[12.5px] font-semibold text-white">
                {entry.badge}
              </span>
              <span className="text-[13px] text-muted">{entry.date}</span>
            </div>
            <h2 className="mt-3.5 text-[19px] font-bold tracking-[-0.025em] text-ink sm:mt-4 sm:text-[22px]">
              {entry.headline}
            </h2>
            <ul className="mt-3.5 space-y-2.5 text-[14px] leading-relaxed text-ink-2 sm:mt-4 sm:space-y-3 sm:text-[15px]">
              {entry.highlights.map((item) => (
                <li key={item} className="flex gap-2.5">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ink" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            {entry.releaseUrl && (
              <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-rule pt-5 text-[14px]">
                {idx === 0 && (
                  <Link
                    href="/download"
                    className="ni-press inline-flex h-9 items-center rounded-full bg-obsidian px-4 font-semibold text-white hover:bg-[#22242b]"
                  >
                    Download {entry.badge}
                  </Link>
                )}
                <a
                  href={entry.releaseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-ink-2 underline decoration-black/20 underline-offset-4 transition-colors hover:text-ink"
                >
                  <span>View {entry.badge} on GitHub</span>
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
