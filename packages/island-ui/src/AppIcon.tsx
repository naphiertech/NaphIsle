"use client";

import React from "react";
import {
  BellIcon as Bell,
  LetterIcon as Mail,
  ChatRoundDotsIcon as MessageSquare,
  MonitorSmartphoneIcon as MonitorSmartphone,
  MusicNote2Icon as Music2,
} from "@solar-icons/react/bold-duotone";

export interface AppIconProps {
  appKey: string;
  appName: string;
  iconDataUrl?: string | null;
  size?: number;
}

/**
 * Renders a real native Windows `.exe` icon when available (`iconDataUrl`),
 * falling back to crisp brand-colored icons for well-known apps in the web simulator.
 */
export function AppIcon({
  appKey,
  appName,
  iconDataUrl,
  size = 18,
}: AppIconProps) {
  if (iconDataUrl) {
    return (
      <img
        src={iconDataUrl}
        alt={appName}
        width={size}
        height={size}
        className="object-contain"
        style={{ width: size, height: size }}
      />
    );
  }

  const key = `${appKey} ${appName}`.toLowerCase();

  if (key.includes("chrome")) {
    return (
      <svg viewBox="0 0 24 24" style={{ width: size, height: size }} aria-hidden="true">
        <path fill="#EA4335" d="M12 2a10 10 0 0 1 8.66 5H12a5 5 0 0 0-4.33 2.5L4.8 4.55A9.97 9.97 0 0 1 12 2Z" />
        <path fill="#34A853" d="M3.34 7a10 10 0 0 0 7.12 14.88l3.7-6.41A5 5 0 0 1 7.67 14.5L3.34 7Z" />
        <path fill="#FBBC05" d="M20.66 7H12a5 5 0 0 1 4.33 7.5l-5.87 7.38A10 10 0 0 0 20.66 7Z" />
        <circle cx="12" cy="12" r="4" fill="#FFFFFF" />
        <circle cx="12" cy="12" r="3.1" fill="#4285F4" />
      </svg>
    );
  }

  if (key.includes("teams")) {
    return (
      <svg viewBox="0 0 24 24" style={{ width: size, height: size }} aria-hidden="true">
        <circle cx="17.5" cy="7.5" r="2.3" fill="#7B83EB" />
        <path fill="#5059C9" d="M14.5 11h5a1.5 1.5 0 0 1 1.5 1.5v4a3.5 3.5 0 0 1-3.5 3.5h-3V11Z" />
        <circle cx="11.5" cy="6.5" r="3" fill="#7B83EB" />
        <rect x="3" y="8" width="11" height="11" rx="2.2" fill="#4B53BC" />
        <path fill="#FFFFFF" d="M6.2 11.1h4.6v1.2H9.2v4.3H7.8v-4.3H6.2v-1.2Z" />
      </svg>
    );
  }

  if (key.includes("outlook")) {
    return (
      <svg viewBox="0 0 24 24" style={{ width: size, height: size }} aria-hidden="true">
        <rect x="8" y="4" width="13" height="16" rx="2.2" fill="#28A8EA" />
        <path fill="#0364B8" d="M8 10.5 14.5 15 21 10.5V18a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2v-7.5Z" />
        <rect x="3" y="7" width="10.5" height="10.5" rx="2" fill="#0078D4" />
        <circle cx="8.25" cy="12.25" r="2.75" fill="none" stroke="#FFFFFF" strokeWidth="1.5" />
      </svg>
    );
  }

  if (key.includes("phone")) {
    return (
      <div
        className="flex items-center justify-center rounded-[5px] bg-gradient-to-br from-[#38bdf8] to-[#2563eb] text-white"
        style={{ width: size, height: size }}
      >
        <MonitorSmartphone style={{ width: size * 0.68, height: size * 0.68 }} />
      </div>
    );
  }

  if (key.includes("discord")) {
    return (
      <div
        className="flex items-center justify-center rounded-[5px] bg-[#5865F2] text-white"
        style={{ width: size, height: size }}
      >
        <MessageSquare style={{ width: size * 0.62, height: size * 0.62 }} />
      </div>
    );
  }

  if (key.includes("mail")) {
    return (
      <div
        className="flex items-center justify-center rounded-[5px] bg-[#0ea5e9] text-white"
        style={{ width: size, height: size }}
      >
        <Mail style={{ width: size * 0.64, height: size * 0.64 }} />
      </div>
    );
  }

  return (
    <div
      className="flex items-center justify-center rounded-[5px] bg-white/14 text-white/85"
      style={{ width: size, height: size }}
    >
      <Bell style={{ width: size * 0.58, height: size * 0.58 }} />
    </div>
  );
}

export interface MediaServiceLogoProps {
  sourceKey?: string;
  sourceLabel?: string;
  sourceIconUrl?: string | null;
  size?: number;
}

/**
 * Renders the crisp brand logo for the active media service (Spotify, YouTube Music,
 * YouTube, Apple Music, SoundCloud, Tidal, Deezer, Twitch, Netflix, VLC), or falls back
 * to the native Windows `.exe` icon for any other player.
 */
export function MediaServiceLogo({
  sourceKey = "",
  sourceLabel = "",
  sourceIconUrl,
  size = 14,
}: MediaServiceLogoProps) {
  const key = `${sourceKey} ${sourceLabel}`.toLowerCase();

  if (key.includes("spotify")) {
    return (
      <svg viewBox="0 0 24 24" style={{ width: size, height: size }} aria-hidden="true">
        <circle cx="12" cy="12" r="12" fill="#1DB954" />
        <path
          fill="none"
          stroke="#0A0A0A"
          strokeWidth="2"
          strokeLinecap="round"
          d="M6.6 9.6c3.4-1 7.6-.8 10.8.8M7.5 13c2.8-.8 6.2-.6 8.9.7M8.4 16.2c2.2-.6 4.8-.5 7 .5"
        />
      </svg>
    );
  }

  if (key.includes("youtube-music") || key.includes("youtube music")) {
    return (
      <svg viewBox="0 0 24 24" style={{ width: size, height: size }} aria-hidden="true">
        <circle cx="12" cy="12" r="12" fill="#FF0000" />
        <circle cx="12" cy="12" r="7.2" fill="none" stroke="#FFFFFF" strokeWidth="1.4" />
        <path fill="#FFFFFF" d="M10.2 8.9 15.6 12l-5.4 3.1V8.9Z" />
      </svg>
    );
  }

  if (key.includes("youtube")) {
    return (
      <svg viewBox="0 0 24 24" style={{ width: size, height: size }} aria-hidden="true">
        <rect x="1" y="4" width="22" height="16" rx="4.5" fill="#FF0000" />
        <path fill="#FFFFFF" d="M10 8.8 15.8 12 10 15.2V8.8Z" />
      </svg>
    );
  }

  if (key.includes("apple-music") || key.includes("apple music")) {
    return (
      <svg viewBox="0 0 24 24" style={{ width: size, height: size }} aria-hidden="true">
        <defs>
          <linearGradient id="ni-am-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FB5C74" />
            <stop offset="100%" stopColor="#FA233B" />
          </linearGradient>
        </defs>
        <rect width="24" height="24" rx="6" fill="url(#ni-am-grad)" />
        <path
          fill="#FFFFFF"
          d="M16.5 6.2 9.8 7.6v7.7a2.1 2.1 0 1 1-1.3-.44c.2 0 .4.03.58.08V7.1c0-.46.32-.85.77-.95l6.8-1.45c.56-.12 1.1.3 1.1.88v7.6a2.1 2.1 0 1 1-1.25-.42V6.2Z"
        />
      </svg>
    );
  }

  if (key.includes("soundcloud")) {
    return (
      <svg viewBox="0 0 24 24" style={{ width: size, height: size }} aria-hidden="true">
        <circle cx="12" cy="12" r="12" fill="#FF5500" />
        <path
          fill="#FFFFFF"
          d="M11.6 15.8h5.3a2.3 2.3 0 0 0 .2-4.6 3.5 3.5 0 0 0-5.5-2.1v6.7Zm-1.4 0V9.7a.6.6 0 0 0-1.2 0v6.1h1.2Zm-2.2 0v-4.6a.6.6 0 0 0-1.2 0v4.6H8Zm-2.2 0v-2.8a.6.6 0 0 0-1.2 0v2.8h1.2Z"
        />
      </svg>
    );
  }

  if (key.includes("tidal")) {
    return (
      <svg viewBox="0 0 24 24" style={{ width: size, height: size }} aria-hidden="true">
        <circle cx="12" cy="12" r="12" fill="#111114" />
        <path
          fill="#FFFFFF"
          d="M7.5 8 10 10.5 7.5 13 5 10.5 7.5 8Zm4.5 0 2.5 2.5L12 13l-2.5-2.5L12 8Zm4.5 0L19 10.5 16.5 13 14 10.5 16.5 8ZM12 12.5l2.5 2.5L12 17.5 9.5 15 12 12.5Z"
        />
      </svg>
    );
  }

  if (key.includes("deezer")) {
    return (
      <svg viewBox="0 0 24 24" style={{ width: size, height: size }} aria-hidden="true">
        <circle cx="12" cy="12" r="12" fill="#18181B" />
        <rect x="4.5" y="14.5" width="3.5" height="2" rx="0.6" fill="#FF9900" />
        <rect x="4.5" y="11.5" width="3.5" height="2" rx="0.6" fill="#FF3B30" />
        <rect x="10.2" y="14.5" width="3.5" height="2" rx="0.6" fill="#A238FF" />
        <rect x="10.2" y="11.5" width="3.5" height="2" rx="0.6" fill="#A238FF" />
        <rect x="10.2" y="8.5" width="3.5" height="2" rx="0.6" fill="#2DD4BF" />
        <rect x="16" y="14.5" width="3.5" height="2" rx="0.6" fill="#38BDF8" />
        <rect x="16" y="11.5" width="3.5" height="2" rx="0.6" fill="#34D399" />
      </svg>
    );
  }

  if (key.includes("twitch")) {
    return (
      <svg viewBox="0 0 24 24" style={{ width: size, height: size }} aria-hidden="true">
        <rect width="24" height="24" rx="6" fill="#9146FF" />
        <path
          fill="#FFFFFF"
          d="M6.5 5 5 8v9.5h3.5V20l2.5-2.5h2.8l4.7-4.7V5h-12Zm10 7.1-2.5 2.5h-3.4l-2 2v-2H6.8V6.8h9.7v5.3Zm-2.3-3.1h-1.4v3.4h1.4V9Zm-3.6 0H9.2v3.4h1.4V9Z"
        />
      </svg>
    );
  }

  if (key.includes("netflix")) {
    return (
      <svg viewBox="0 0 24 24" style={{ width: size, height: size }} aria-hidden="true">
        <rect width="24" height="24" rx="5" fill="#141414" />
        <path fill="#E50914" d="M7.5 4.5h2.8l4.2 10.6V4.5h2.5v15h-2.8L10 8.9v10.6H7.5v-15Z" />
      </svg>
    );
  }

  if (key.includes("vlc")) {
    return (
      <svg viewBox="0 0 24 24" style={{ width: size, height: size }} aria-hidden="true">
        <circle cx="12" cy="12" r="12" fill="#FF8800" />
        <path fill="#FFFFFF" d="M12 5.5 8 17.5h8L12 5.5Z" />
        <path fill="#FF8800" d="M10.1 11.2h3.8l.6 1.8H9.5l.6-1.8Z" />
      </svg>
    );
  }

  if (sourceIconUrl) {
    return (
      <img
        src={sourceIconUrl}
        alt={sourceLabel || "Media"}
        width={size}
        height={size}
        className="rounded-full object-contain"
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      className="flex items-center justify-center rounded-full bg-white/15 text-white"
      style={{ width: size, height: size }}
    >
      <Music2 style={{ width: size * 0.62, height: size * 0.62 }} />
    </span>
  );
}
