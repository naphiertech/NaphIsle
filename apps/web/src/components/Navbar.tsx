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
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between px-4 sm:px-8 lg:px-11">
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="ni-press flex items-center gap-2.5 rounded-lg text-[18px] font-bold tracking-[-0.025em] text-ink"
        >
          <BrandMark size={28} />
          <span>NaphIsle</span>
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
            className="ni-press inline-flex h-10 items-center gap-2 rounded-full bg-obsidian px-4 text-[13.5px] font-semibold text-white shadow-[var(--shadow-xs)] transition-[transform,background-color] duration-150 ease-out hover:bg-[#22242b]"
          >
            <WindowsIcon className="h-3.5 w-3.5 shrink-0" />
            <span>Get NaphIsle</span>
          </Link>

          <button
            type="button"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-panel"
            onClick={() => setMobileOpen((v) => !v)}
            className="ni-press inline-flex h-10 w-10 items-center justify-center rounded-full border border-rule bg-white text-ink md:hidden"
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

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <nav
          id="mobile-nav-panel"
          aria-label="Mobile navigation"
          className="border-t border-rule bg-white px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMobileOpen(false)}
                  className={`flex min-h-[44px] items-center rounded-xl px-3 text-[15px] transition-colors hover:bg-paper-2 hover:text-ink ${
                    active
                      ? "bg-paper-2 font-semibold text-ink"
                      : "font-medium text-ink-2"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
