"use client";

import Link from "next/link";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[62vh] max-w-[640px] flex-col items-center justify-center px-4 py-20 text-center sm:px-8">
      <span className="rounded-full bg-paper-2 px-3 py-1 font-mono text-[12px] font-semibold text-ink-2">
        Something went wrong
      </span>
      <h1 className="mt-5 text-[34px] leading-[1.1] font-bold tracking-[-0.035em] text-ink sm:text-[44px]">
        Unable to load this page.
      </h1>
      <p className="mt-3 text-[15.5px] leading-relaxed text-ink-2">
        An unexpected error occurred while rendering this view. Try refreshing
        or return to the home page.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="ni-press inline-flex h-11 items-center rounded-full bg-obsidian px-6 text-[14px] font-semibold text-white hover:bg-[#22242b]"
        >
          Try again
        </button>
        <Link
          href="/"
          className="ni-press inline-flex h-11 items-center rounded-full border border-rule bg-white px-5 text-[14px] font-semibold text-ink hover:border-[#c4c7d0]"
        >
          Back to home
        </Link>
      </div>
    </div>
  );
}
