import type { Metadata } from "next";
import Link from "next/link";
import {
  DownloadMinimalisticIcon as Download,
  CodeSquareIcon as Terminal,
  ShieldCheckIcon,
  SquareArrowRightUpIcon,
} from "@solar-icons/react/bold-duotone";
import { WindowsIcon } from "@/components/BrandMark";
import { fetchPublishedGitHubReleases } from "@/lib/github-releases";
import { getReleaseAssets, type ReleaseAssets } from "@/lib/release";
import {
  GITHUB_OWNER,
  GITHUB_RELEASES_URL,
  GITHUB_REPO,
  GITHUB_REPO_URL,
  PUBLISHED_RELEASE_VERSION,
} from "@/lib/site";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Download",
  description:
    "Download Bezell for Windows 10 & 11 or compile locally from the public Rust & Tauri v2 repository. Free for personal use and source-available.",
  alternates: {
    canonical: "/download",
  },
};

async function resolveLatestRelease(): Promise<ReleaseAssets> {
  const liveReleases = await fetchPublishedGitHubReleases({
    owner: GITHUB_OWNER,
    repo: GITHUB_REPO,
    repoUrl: GITHUB_REPO_URL,
    revalidateSeconds: 300,
  });

  const latest = liveReleases[0];
  if (latest) {
    return {
      published: true,
      version: latest.version,
      tag: latest.tag,
      exeFilename: latest.exeFilename,
      msiFilename: latest.msiFilename,
      checksumsFilename: latest.checksumsFilename,
      exeUrl: latest.exeUrl,
      msiUrl: latest.msiUrl,
      checksumsUrl: latest.checksumsUrl,
      releaseUrl: latest.releaseUrl,
      verifyCommand: latest.verifyCommand,
    };
  }

  return getReleaseAssets(PUBLISHED_RELEASE_VERSION, GITHUB_REPO_URL);
}

export default async function DownloadPage() {
  const release = await resolveLatestRelease();

  return (
    <div className="mx-auto max-w-[880px] px-4 py-10 sm:px-8 sm:py-12 lg:py-16">
      <p className="text-[13px] font-medium text-muted sm:text-[13.5px]">
        Download
      </p>
      <h1 className="mt-2 text-[32px] leading-[1.08] font-bold tracking-[-0.035em] text-ink sm:text-[44px] lg:text-[52px]">
        Download Bezell for Windows.
      </h1>
      <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-2 sm:mt-4 sm:text-[17px]">
        100% free for personal use, source-available, and built in Rust with
        Tauri v2. All 12 widgets and Windows Live HUDs are included with zero
        accounts, zero paywalls, and local-only SQLite storage.
      </p>

      <div className="mt-7 grid gap-4 sm:mt-10 sm:grid-cols-2 sm:gap-5">
        {release.published ? (
          <div className="flex min-w-0 flex-col justify-between rounded-[20px] border border-rule bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-paper-2 px-3 py-1 text-[12px] font-medium text-ink-2">
                <WindowsIcon className="h-3.5 w-3.5" />
                <span>Windows x64 · {release.tag}</span>
              </div>
              <h2 className="mt-4 text-[20px] font-bold tracking-[-0.02em] text-ink">
                Windows Installer ({release.tag})
              </h2>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">
                Per-user NSIS setup with zero admin UAC prompt, WebView2
                bootstrapper fallback for Windows 10, and clean upgrade and
                uninstall handling.
              </p>
            </div>
            <div className="mt-6 flex flex-col gap-2.5">
              <a
                href={release.exeUrl}
                className="ni-press inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-obsidian px-5 text-[14px] font-semibold text-white hover:bg-[#22242b]"
              >
                <Download className="h-4 w-4" />
                <span>Download Bezell {release.tag} (.exe)</span>
              </a>
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-1 text-[12.5px] font-medium text-muted">
                <a
                  href={release.msiUrl}
                  className="inline-flex items-center gap-1 transition-colors hover:text-ink"
                >
                  <span>MSI Installer (.msi)</span>
                </a>
                <span aria-hidden="true" className="text-rule">
                  ·
                </span>
                <a
                  href={release.checksumsUrl}
                  className="inline-flex items-center gap-1 font-mono text-[12px] transition-colors hover:text-ink"
                >
                  <span>{release.checksumsFilename}</span>
                </a>
                <span aria-hidden="true" className="text-rule">
                  ·
                </span>
                <a
                  href={release.releaseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 transition-colors hover:text-ink"
                >
                  <span>Release notes</span>
                  <SquareArrowRightUpIcon className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex min-w-0 flex-col justify-between rounded-[20px] border border-rule bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-paper-2 px-3 py-1 text-[12px] font-medium text-ink-2">
                <WindowsIcon className="h-3.5 w-3.5" />
                Windows x64 (Standard PC)
              </div>
              <h2 className="mt-4 text-[20px] font-bold tracking-[-0.02em] text-ink">
                Windows Installer — Coming Soon
              </h2>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">
                Native Rust + WebView2 Windows executable and NSIS/MSI installer
                for Intel and AMD Windows 10/11 desktops and laptops. Build
                locally right now while the first installer release is prepared.
              </p>
            </div>
            <div className="mt-6 flex flex-col gap-2">
              <a
                href="#build-from-source"
                className="ni-press inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-obsidian px-5 text-[14px] font-semibold text-white hover:bg-[#22242b]"
              >
                <Download className="h-4 w-4" />
                Build Bezell (.exe)
              </a>
              <a
                href={GITHUB_RELEASES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1 pt-1 text-[12.5px] font-medium text-muted transition-colors hover:text-ink"
              >
                <span>Follow GitHub Releases</span>
                <SquareArrowRightUpIcon className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        )}

        <div className="flex min-w-0 flex-col justify-between rounded-[20px] border border-rule bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-paper-2 px-3 py-1 text-[12px] font-medium text-ink-2">
              <Terminal className="h-3.5 w-3.5" />
              From Source (Monorepo)
            </div>
            <h2 className="mt-4 text-[20px] font-bold tracking-[-0.02em] text-ink">
              Compile Locally
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">
              Inspect every line of Rust Win32/WinRT and React code and compile
              an unsigned or self-signed binary directly.
            </p>
          </div>
          <div className="mt-6">
            <code className="block overflow-x-auto rounded-xl bg-[#0a0a0a] px-4 py-3 text-[12.5px] whitespace-nowrap text-[#f5f5f5]">
              pnpm --filter @bezell/desktop tauri build
            </code>
          </div>
        </div>
      </div>

      {release.published && (
        <section
          id="verify-download"
          aria-labelledby="verify-download-heading"
          className="mt-5 rounded-[20px] border border-rule bg-white p-5 shadow-[var(--shadow-card)] sm:mt-6 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-[15.5px] font-semibold text-ink">
              <ShieldCheckIcon className="h-4 w-4 text-ink-2" />
              <h2 id="verify-download-heading">
                Verify download &amp; Windows SmartScreen
              </h2>
            </div>
            <a
              href={release.checksumsUrl}
              className="inline-flex items-center gap-1 font-mono text-[12.5px] font-medium text-ink-2 underline decoration-black/20 underline-offset-4 transition-colors hover:text-ink"
            >
              <span>Download {release.checksumsFilename}</span>
              <SquareArrowRightUpIcon className="h-3.5 w-3.5" />
            </a>
          </div>
          <p className="mt-2.5 text-[14px] leading-relaxed text-ink-2">
            Bezell community releases are currently unsigned (no paid
            Authenticode certificate yet). Windows Defender SmartScreen may show
            an unrecognized-app warning on first run — click{" "}
            <strong className="font-semibold text-ink">More info</strong> →{" "}
            <strong className="font-semibold text-ink">Run anyway</strong> after
            verifying the installer hash against{" "}
            <code className="rounded bg-paper-2 px-1.5 py-0.5 font-mono text-[12.5px] text-ink">
              {release.checksumsFilename}
            </code>{" "}
            in PowerShell:
          </p>
          <pre className="mt-3 overflow-x-auto rounded-xl bg-obsidian px-4 py-3 font-mono text-[12.5px] text-[#f5f5f5]">
            {release.verifyCommand}
          </pre>
        </section>
      )}

      <section
        id="requirements"
        className="mt-10 border-t border-[#e2e2e2] pt-8 sm:mt-14 sm:pt-10"
      >
        <h2 className="text-[22px] font-bold tracking-[-0.025em] text-[#111111]">
          System requirements
        </h2>
        <dl className="mt-5 divide-y divide-[#e2e2e2] border-t border-b border-[#e2e2e2] text-[14.5px]">
          {[
            { label: "Operating System", value: "Windows 10 (1809+) or Windows 11 (recommended)" },
            { label: "Architecture", value: "x64 and ARM64" },
            { label: "Runtime", value: "Microsoft Edge WebView2 (preinstalled on Windows 11)" },
            { label: "Storage", value: "Local SQLite in %LOCALAPPDATA%\\Bezell" },
          ].map((row) => (
            <div
              key={row.label}
              className="flex flex-col justify-between gap-1 py-3.5 sm:flex-row sm:items-center"
            >
              <dt className="text-[#6b6b6b]">{row.label}</dt>
              <dd className="font-medium text-[#111111]">{row.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section
        id="build-from-source"
        className="mt-8 scroll-mt-24 rounded-2xl border border-rule bg-paper-2 p-5 sm:mt-12 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[17px] font-semibold text-ink">
            Quick start from the official repository
          </h3>
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[13px] font-medium text-ink-2 transition-colors hover:text-ink"
          >
            <span>View on GitHub</span>
            <SquareArrowRightUpIcon className="h-3.5 w-3.5" />
          </a>
        </div>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-obsidian p-4 font-mono text-[13px] leading-relaxed text-[#f5f5f5]">
{`git clone ${GITHUB_REPO_URL}.git
cd Bezell
pnpm install
pnpm dev:desktop   # Launch live Bezell desktop island
pnpm build:desktop # Build release Bezell.exe + installer`}
        </pre>
        <p className="mt-3 text-[13.5px] text-muted">
          Personal, non-commercial builds are permitted under our{" "}
          <Link href="/terms" className="font-medium text-ink underline">
            Terms &amp; License
          </Link>
          . Need help enabling Windows notifications or Claude Code hooks? Visit{" "}
          <Link href="/support" className="font-medium text-ink underline">
            Support &amp; FAQ
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
