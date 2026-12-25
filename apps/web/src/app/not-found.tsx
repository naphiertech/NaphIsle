import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[62vh] max-w-[640px] flex-col items-center justify-center px-4 py-20 text-center sm:px-8">
      <span className="rounded-full bg-paper-2 px-3 py-1 font-mono text-[12px] font-semibold text-ink-2">
        404
      </span>
      <h1 className="mt-5 text-[36px] leading-[1.08] font-bold tracking-[-0.035em] text-ink sm:text-[46px]">
        Page not found.
      </h1>
      <p className="mt-3 text-[16px] leading-relaxed text-ink-2">
        The page you&apos;re looking for doesn&apos;t exist or may have moved.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="ni-press inline-flex h-11 items-center rounded-full bg-obsidian px-6 text-[14px] font-semibold text-white hover:bg-[#22242b]"
        >
          Back to home
        </Link>
        <Link
          href="/support"
          className="ni-press inline-flex h-11 items-center rounded-full border border-rule bg-white px-5 text-[14px] font-semibold text-ink hover:border-[#c4c7d0]"
        >
          Support &amp; FAQ
        </Link>
      </div>
    </div>
  );
}
