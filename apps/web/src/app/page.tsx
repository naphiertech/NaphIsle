import Link from "next/link";
import {
  AltArrowRightIcon as ChevronRight,
  CodeSquareIcon,
} from "@solar-icons/react/bold-duotone";
import { WindowsIcon } from "@/components/BrandMark";
import { HeroAsciiField } from "@/components/HeroAsciiField";
import { LaptopSimulator } from "@/components/LaptopSimulator";
import { FeatureScenes } from "@/components/FeatureScenes";
import { EverydayGrid } from "@/components/EverydayGrid";

export default function HomePage() {
  return (
    <>
      {/* Hero + Interactive Laptop Simulator */}
      <section className="relative overflow-x-clip">
        <HeroAsciiField />

        <div className="relative z-10 mx-auto max-w-[1320px] px-4 pt-6 pb-12 text-center sm:px-8 sm:pt-12 sm:pb-16 lg:px-11 lg:pt-16 lg:pb-20">
          <Link
            href="/whats-new"
            className="ni-press inline-flex max-w-full flex-nowrap items-center justify-center gap-1.5 rounded-full border border-rule bg-white/95 py-1 pr-2.5 pl-1 text-[12px] text-ink-2 shadow-[var(--shadow-xs)] backdrop-blur-xs transition-colors hover:border-[#c8cbd3] sm:gap-2 sm:pr-3 sm:pl-1.5 sm:text-[13px]"
          >
            <span className="shrink-0 whitespace-nowrap rounded-full bg-obsidian px-2 py-0.5 text-[11px] font-semibold text-white sm:px-2.5 sm:text-[12px]">
              Free &amp; Source-Available
            </span>
            <span className="truncate sm:hidden">
              12 native widgets &amp; HUDs
            </span>
            <span className="hidden truncate sm:inline">
              Live HUDs, Quick Controls &amp; 12 native widgets
            </span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted" />
          </Link>

          <h1 className="mx-auto mt-5 max-w-[820px] text-[29px] leading-[1.08] font-bold tracking-[-0.038em] text-ink sm:mt-7 sm:text-[52px] sm:leading-[1.06] sm:tracking-[-0.04em] lg:text-[62px]">
            Everything you reach for,
            <span className="block font-semibold text-ink italic">
              tucked into one edge.
            </span>
          </h1>

          <p className="mx-auto mt-3.5 max-w-[580px] text-[14.5px] leading-[1.55] text-ink-2 sm:mt-5 sm:text-[17px] lg:text-[18px] lg:leading-relaxed">
            Synced lyrics, Windows hardware HUDs, quick controls, weather, system
            vitals, and clipboard history — built natively in Rust so it stays
            weightless.
          </p>

          <div className="mt-5 flex flex-col items-center gap-3 sm:mt-8 sm:gap-4">
            <Link
              href="/download"
              className="ni-press inline-flex h-11 w-full max-w-[272px] items-center justify-center gap-2.5 rounded-full bg-obsidian px-7 text-[14.5px] font-semibold text-white shadow-[var(--shadow-card)] transition-[transform,background-color] duration-150 ease-out hover:bg-[#22242b] sm:h-12 sm:w-auto sm:max-w-none sm:text-[15px]"
            >
              <WindowsIcon className="h-4 w-4 shrink-0" />
              <span>Download for Windows</span>
            </Link>

            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[12px] text-muted sm:gap-x-3 sm:text-[13px]">
              <span className="inline-flex items-center gap-x-2 sm:gap-x-3">
                <span>100% free for personal use</span>
                <span aria-hidden="true" className="text-black/30 sm:hidden">·</span>
                <span aria-hidden="true" className="hidden text-rule sm:inline">|</span>
                <span>Source-available</span>
              </span>
              <span aria-hidden="true" className="hidden text-rule sm:inline">|</span>
              <span className="inline-flex items-center gap-x-2 sm:gap-x-3">
                <span>100% local SQLite</span>
                <span aria-hidden="true" className="text-black/30 sm:hidden">·</span>
                <span aria-hidden="true" className="hidden text-rule sm:inline">|</span>
                <span>Windows 10 &amp; 11</span>
              </span>
            </div>
          </div>

          <LaptopSimulator />
        </div>
      </section>

      {/* Sticky Pinned-Chapters Feature Showcase */}
      <FeatureScenes />

      {/* 9-Card Split Everyday Capabilities Grid */}
      <EverydayGrid />

      {/* Atmospheric Closing Download CTA Card */}
      <section
        id="get"
        className="bg-paper px-4 py-10 sm:px-8 sm:py-16 lg:px-11 lg:py-24"
      >
        <div className="relative mx-auto max-w-[1320px] overflow-hidden rounded-[22px] border border-rule bg-paper-2 shadow-[var(--shadow-elevated)] sm:rounded-[28px]">
          {/* Bespoke monochrome misty modernist horizon */}
          <img
            src="/images/cta-horizon.jpg"
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-bottom select-none"
          />

          {/* High-contrast upper mist scrim for crisp text legibility at every width */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#f7f8fa]/90 via-[#f7f8fa]/64 to-transparent sm:from-[#f7f8fa]/86 sm:via-[#f7f8fa]/56"
          />

          <div className="relative z-10 mx-auto flex max-w-[680px] flex-col items-center px-5 pt-11 pb-20 text-center sm:px-10 sm:pt-20 sm:pb-36 lg:pt-28 lg:pb-60">
            <h2 className="text-[30px] leading-[1.08] font-bold tracking-[-0.04em] text-ink sm:text-[44px] lg:text-[52px] lg:leading-[1.06]">
              Own your{" "}
              <span className="font-semibold text-muted italic">
                screen edge.
              </span>
            </h2>

            <p className="mt-3 max-w-[520px] text-[14.5px] leading-[1.55] text-ink-2 sm:mt-4 sm:text-[16.5px] lg:text-[17px] lg:leading-[1.6]">
              Native Windows (.exe) built in Rust &amp; Tauri v2 — all 12
              widgets, Windows Live HUDs, and local SQLite storage. 100% free
              for personal use and source-available.
            </p>

            {/* Consistent monochrome CTA pill pair (2 actions max) */}
            <div className="mt-6 flex w-full max-w-[296px] flex-col items-stretch justify-center gap-2.5 sm:mt-8 sm:w-auto sm:max-w-none sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
              <Link
                href="/download"
                className="ni-press inline-flex h-11 items-center justify-center gap-2.5 rounded-full bg-obsidian px-7 text-[14.5px] font-semibold text-white shadow-[var(--shadow-card)] transition-[transform,background-color] duration-150 ease-out hover:-translate-y-[1px] hover:bg-[#22242b] sm:h-12 sm:text-[15px]"
              >
                <WindowsIcon className="h-4 w-4 shrink-0" />
                <span>Download for Windows</span>
              </Link>

              <Link
                href="/download#build-from-source"
                className="ni-press inline-flex h-11 items-center justify-center gap-2 rounded-full border border-rule bg-white/94 px-6 text-[14px] font-semibold text-ink shadow-[var(--shadow-xs)] backdrop-blur-xs transition-[transform,background-color,border-color] duration-150 ease-out hover:-translate-y-[1px] hover:border-[#c4c7d0] hover:bg-white sm:h-12 sm:text-[14.5px]"
              >
                <CodeSquareIcon className="h-4 w-4 shrink-0 text-ink-2" />
                <span>Build from source</span>
              </Link>
            </div>

            {/* Single-line honest platform metadata + secondary links */}
            <p className="mt-5 text-[12px] leading-relaxed font-medium text-muted sm:mt-6 sm:text-[13px]">
              Windows 10/11 (x64 &amp; ARM64) · Free &amp; Source-Available ·{" "}
              <Link
                href="/whats-new"
                className="text-ink underline decoration-black/25 underline-offset-4 transition-colors hover:decoration-black"
              >
                What&apos;s new
              </Link>{" "}
              ·{" "}
              <Link
                href="/support"
                className="text-ink underline decoration-black/25 underline-offset-4 transition-colors hover:decoration-black"
              >
                Support
              </Link>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
