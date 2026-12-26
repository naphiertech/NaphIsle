import Link from "next/link";
import {
  GlobalIcon,
  SquareArrowRightUpIcon,
} from "@solar-icons/react/bold-duotone";
import { BrandMark } from "./BrandMark";
import {
  CREATOR_WEBSITE_URL,
  GITHUB_PROFILE_URL,
  LINKEDIN_URL,
} from "@/lib/site";

function GitHubGlyph({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 .5C5.648.5.5 5.648.5 12c0 5.084 3.292 9.395 7.863 10.916.575.106.786-.25.786-.555 0-.274-.01-1.002-.016-1.966-3.198.695-3.873-1.541-3.873-1.541-.523-1.328-1.277-1.682-1.277-1.682-1.044-.714.079-.7.079-.7 1.154.081 1.762 1.185 1.762 1.185 1.026 1.758 2.691 1.25 3.347.956.104-.743.402-1.25.73-1.538-2.553-.29-5.238-1.276-5.238-5.68 0-1.255.449-2.281 1.184-3.085-.119-.29-.513-1.46.112-3.043 0 0 .966-.309 3.164 1.178A11.02 11.02 0 0 1 12 6.068c.978.005 1.963.132 2.883.388 2.196-1.487 3.16-1.178 3.16-1.178.627 1.583.233 2.753.114 3.043.737.804 1.182 1.83 1.182 3.085 0 4.415-2.69 5.387-5.252 5.672.413.356.781 1.057.781 2.131 0 1.539-.014 2.78-.014 3.158 0 .308.208.667.792.554C20.213 21.391 23.5 17.081 23.5 12 23.5 5.648 18.352.5 12 .5Z" />
    </svg>
  );
}

function LinkedInGlyph({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M19.7 3H4.3A1.3 1.3 0 0 0 3 4.3v15.4A1.3 1.3 0 0 0 4.3 21h15.4a1.3 1.3 0 0 0 1.3-1.3V4.3A1.3 1.3 0 0 0 19.7 3ZM8.34 18.34H5.67V9.75h2.67v8.59ZM7 8.58a1.55 1.55 0 1 1 0-3.1 1.55 1.55 0 0 1 0 3.1Zm11.34 9.76h-2.67v-4.18c0-1-.02-2.28-1.39-2.28-1.39 0-1.6 1.08-1.6 2.2v4.26h-2.67V9.75h2.56v1.17h.04c.36-.68 1.23-1.39 2.53-1.39 2.7 0 3.2 1.78 3.2 4.09v4.72Z" />
    </svg>
  );
}

const CREATOR_LINKS = [
  {
    label: "GitHub",
    handle: "@naphiertech",
    href: GITHUB_PROFILE_URL,
    Icon: GitHubGlyph,
  },
  {
    label: "LinkedIn",
    handle: "Naphier Awalie",
    href: LINKEDIN_URL,
    Icon: LinkedInGlyph,
  },
  {
    label: "Website",
    handle: "naphierawalie.tech",
    href: CREATOR_WEBSITE_URL,
    Icon: GlobalIcon,
  },
];

export function Footer() {
  return (
    <footer className="border-t border-rule bg-white text-ink">
      <div className="mx-auto max-w-[1320px] px-4 pt-10 pb-8 sm:px-8 sm:pt-12 sm:pb-10 lg:px-11 lg:pt-16 lg:pb-12">
        <div className="grid grid-cols-2 gap-x-6 gap-y-7 lg:grid-cols-12 lg:gap-8">
          {/* Brand column */}
          <div className="col-span-2 lg:col-span-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 rounded-lg text-[18px] font-bold tracking-[-0.025em] text-ink"
            >
              <BrandMark size={26} />
              <span>Bezell</span>
            </Link>
            <p className="mt-2.5 max-w-[360px] text-[13px] leading-[1.6] text-muted lg:mt-4 lg:max-w-[300px] lg:text-[13.5px] lg:leading-[1.65]">
              A calm, always-within-reach liquid island at the edge of your
              Windows screen. Built in Rust with Tauri v2 — free for personal
              use, local-first, and source-available.
            </p>
          </div>

          {/* Product column */}
          <div className="col-span-1 lg:col-span-2">
            <h2 className="text-[13px] font-semibold text-ink lg:text-[13.5px]">
              Product
            </h2>
            <ul className="mt-3 space-y-2 text-[13px] text-muted lg:mt-4 lg:space-y-2.5 lg:text-[13.5px]">
              <li>
                <Link
                  href="/#features"
                  className="transition-colors hover:text-ink"
                >
                  Features
                </Link>
              </li>
              <li>
                <Link
                  href="/download"
                  className="transition-colors hover:text-ink"
                >
                  Download
                </Link>
              </li>
              <li>
                <Link
                  href="/download#build-from-source"
                  className="transition-colors hover:text-ink"
                >
                  Build from source
                </Link>
              </li>
              <li>
                <Link
                  href="/whats-new"
                  className="transition-colors hover:text-ink"
                >
                  What&apos;s new
                </Link>
              </li>
            </ul>
          </div>

          {/* Resources column */}
          <div className="col-span-1 lg:col-span-2">
            <h2 className="text-[13px] font-semibold text-ink lg:text-[13.5px]">
              Resources
            </h2>
            <ul className="mt-3 space-y-2 text-[13px] text-muted lg:mt-4 lg:space-y-2.5 lg:text-[13.5px]">
              <li>
                <Link
                  href="/support#faq"
                  className="transition-colors hover:text-ink"
                >
                  FAQ
                </Link>
              </li>
              <li>
                <Link
                  href="/support#feedback"
                  className="transition-colors hover:text-ink"
                >
                  Feedback
                </Link>
              </li>
              <li>
                <Link
                  href="/download#requirements"
                  className="transition-colors hover:text-ink"
                >
                  Requirements
                </Link>
              </li>
              <li>
                <Link
                  href="/privacy"
                  className="transition-colors hover:text-ink"
                >
                  Privacy
                </Link>
              </li>
              <li>
                <Link
                  href="/terms"
                  className="transition-colors hover:text-ink"
                >
                  Terms &amp; License
                </Link>
              </li>
            </ul>
          </div>

          {/* Creator Links column (single clean location — zero duplication) */}
          <div className="col-span-2 lg:col-span-4">
            <h2 className="text-[13px] font-semibold text-ink lg:text-[13.5px]">
              Connect
            </h2>
            <p className="mt-2 hidden text-[13.5px] leading-[1.6] text-muted lg:mt-3 lg:block">
              Built by Naphier Awalie. Follow releases, browse the source code,
              or reach out directly.
            </p>

            <div className="mt-3 grid grid-cols-3 gap-2 lg:mt-4 lg:flex lg:flex-col lg:gap-2">
              {CREATOR_LINKS.map(({ label, handle, href, Icon }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex min-h-[38px] items-center justify-center rounded-full border border-rule bg-paper px-2.5 py-2 text-[12.5px] transition-[transform,background-color,border-color,box-shadow] duration-150 ease-out hover:-translate-y-[1px] hover:border-[#c8cbd3] hover:bg-white hover:shadow-[var(--shadow-xs)] active:scale-[0.98] lg:min-h-[40px] lg:justify-between lg:px-3.5 lg:text-[13px]"
                >
                  <span className="flex items-center gap-1.5 font-medium text-ink lg:gap-2.5">
                    <Icon className="h-4 w-4 shrink-0 text-ink-2 transition-colors group-hover:text-ink" />
                    <span>{label}</span>
                    <span className="hidden font-normal text-muted lg:inline">
                      {handle}
                    </span>
                  </span>
                  <SquareArrowRightUpIcon className="hidden h-3.5 w-3.5 text-muted transition-colors group-hover:text-ink lg:block" />
                </a>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-col justify-between gap-1.5 border-t border-rule pt-5 text-[12px] text-muted sm:flex-row sm:items-center lg:mt-12 lg:gap-2 lg:pt-6 lg:text-[12.5px]">
          <span>
            © 2026 Bezell · All Rights Reserved ·{" "}
            <Link
              href="/terms"
              className="underline decoration-black/20 underline-offset-4 transition-colors hover:text-ink hover:decoration-black"
            >
              Free &amp; Source-Available
            </Link>
          </span>
          <span>Not affiliated with Apple or Microsoft.</span>
        </div>
      </div>
    </footer>
  );
}
