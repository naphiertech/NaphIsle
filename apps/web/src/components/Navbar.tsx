"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark, WindowsIcon } from "./BrandMark";

const NAV_LINKS = [
  { href: "/#features", label: "Features" },
  { href: "/whats-new", label: "What's new" },
  { href: "/support", label: "Support" },
  { href: "/privacy", label: "Privacy" },
];

export function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (href: string) => {
    if (href.startsWith("/#")) return false;
    return pathname === href;
  };

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-rule/90 bg-paper/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1320px] items-center justify-between px-4 sm:px-8 md:h-16 lg:px-11">
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="ni-press flex items-center gap-2 rounded-lg text-[17px] font-bold tracking-[-0.025em] text-ink md:gap-2.5 md:text-[18px]"
        >
          <BrandMark size={28} />
          <span>Bezell</span>
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-7 text-[14px] font-medium text-ink-2 md:flex"
        >
          {NAV_LINKS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-md px-1 py-0.5 transition-colors hover:text-ink ${
                  active ? "font-semibold text-ink" : ""
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/download"
            onClick={() => setMobileOpen(false)}
            className="ni-press inline-flex h-9 items-center gap-1.5 rounded-full bg-obsidian px-3.5 text-[13px] font-semibold text-white shadow-[var(--shadow-xs)] transition-[transform,background-color] duration-150 ease-out hover:bg-[#22242b] md:h-10 md:gap-2 md:px-4 md:text-[13.5px]"
          >
            <WindowsIcon className="h-3.5 w-3.5 shrink-0" />
            <span>Get Bezell</span>
          </Link>

          <button
            type="button"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-panel"
            onClick={() => setMobileOpen((v) => !v)}
            className="ni-press inline-flex h-9 w-9 items-center justify-center rounded-full border border-rule bg-white text-ink md:hidden"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="none"
              aria-hidden="true"
            >
              {mobileOpen ? (
                <>
                  <path
                    d="M4.5 4.5L13.5 13.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                  <path
                    d="M13.5 4.5L4.5 13.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </>
              ) : (
                <>
                  <path
                    d="M3.5 6H14.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                  <path
                    d="M3.5 12H14.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </>
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer with light backdrop dismiss */}
      {mobileOpen && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-x-0 top-14 bottom-0 z-30 bg-black/15 backdrop-blur-[1px] md:hidden"
          />
          <nav
            id="mobile-nav-panel"
            aria-label="Mobile navigation"
            className="relative z-40 border-t border-rule bg-white/98 px-4 pt-2.5 pb-4 shadow-[var(--shadow-elevated)] backdrop-blur-md md:hidden"
          >
            <div className="grid grid-cols-2 gap-1.5">
              {NAV_LINKS.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={`flex min-h-[44px] items-center justify-between rounded-xl border px-3.5 text-[14.5px] transition-colors ${
                      active
                        ? "border-obsidian bg-obsidian font-semibold text-white"
                        : "border-rule/70 bg-paper font-medium text-ink-2 hover:bg-paper-2 hover:text-ink"
                    }`}
                  >
                    <span>{item.label}</span>
                    {active && (
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-white"
                      />
                    )}
                  </Link>
                );
              })}
            </div>
            <div className="mt-2.5 flex items-center justify-between border-t border-rule/80 pt-2.5 text-[12px] text-muted">
              <span>Windows 10 &amp; 11 · Local-first</span>
              <Link
                href="/terms"
                onClick={() => setMobileOpen(false)}
                className="font-medium text-ink underline decoration-black/20 underline-offset-4"
              >
                Terms &amp; License
              </Link>
            </div>
          </nav>
        </>
      )}
    </header>
  );
}
