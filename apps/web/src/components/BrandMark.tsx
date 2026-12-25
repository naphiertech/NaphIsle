import React from "react";

export function BrandMark({
  inverted = false,
  size = 28,
}: {
  inverted?: boolean;
  size?: number;
}) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[7px] bg-obsidian"
      style={{ width: size, height: size }}
    >
      <img
        src="/images/naphisle-logo.png"
        alt=""
        width={size}
        height={size}
        decoding="async"
        className={`h-full w-full object-cover ${inverted ? "invert" : ""}`}
      />
    </span>
  );
}

export function WindowsIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <rect x="1" y="1" width="6.2" height="6.2" rx="0.8" />
      <rect x="8.8" y="1" width="6.2" height="6.2" rx="0.8" />
      <rect x="1" y="8.8" width="6.2" height="6.2" rx="0.8" />
      <rect x="8.8" y="8.8" width="6.2" height="6.2" rx="0.8" />
    </svg>
  );
}
