export const metadata = {
  title: "What's new · NaphIsle",
};

const RELEASES = [
  {
    version: "v1.1.0",
    date: "December 2026",
    headline:
      "Windows Live HUDs, Quick Controls, Keyless Weather & System Vitals",
    highlights: [
      "Windows Live HUDs: transient closed-pill notifications for AC Power & Battery (plug/unplug + single low-battery alert), Bluetooth device connect/disconnect with reported battery percentage, Caps Lock & Num Lock toggles, and Display Brightness changes — each individually toggleable in Settings.",
      "Quick Controls widget: Keep-Awake (Caffeine) duration presets (∞, 30m, 1h, 2h) with an active closed-pill badge, DDC/CI & WMI display brightness slider, Wi-Fi and Bluetooth radio toggles, mic mute, instant Lock PC & Screen Snip, 2-step confirmed Sleep, and a non-click-through virtual-screen Color Eyedropper that previews live #HEX in the closed pill and saves straight to Clipboard history.",
      "Keyless Weather widget: Open-Meteo city search plus opt-in Detect City, °C/°F toggle, 5-hour forecast strip, 15-minute SQLite cache with offline fallback, and an optional closed-pill temperature badge.",
      "System Vitals widget: demand-gated 2-second CPU, RAM, and network sparklines (0% idle background polling when closed), optional battery readout, and Top 3 processes with real native .exe icons and 2-step safe End Task.",
      "Multi-source parallel synced lyrics engine (LRCLIB + YouTube Music timed lyrics + lyrics.ovh fallback) with SQLite cache, deep media window focus resolver, real SMTC capability dimming, auto-scaled 12-widget dot rail with keyboard arrow cycling, and Solar BoldDuotone icons across desktop and web.",
    ],
  },
  {
    version: "v1.0.0",
    date: "December 2026",
    headline: "NaphIsle Launch — Liquid Island for Windows",
    highlights: [
      "Liquid-form Dynamic Island shell with spring physics, concave SVG notch ears, Floating pill mode, 4-edge docking (Top, Bottom, Left, Right), and Standard / Wide / Tall sizes.",
      "Core 9 widgets built into one shared codebase: Clock, Now Playing (WinRT SMTC), Focus Timer (Pomodoro, Zen with ambient noise + screen dim overlay, Timer, Stopwatch), Notes with checklists, Inbox notifications, Clipboard history with Lightbox & Text Editor, Volume Mixer with rotary knob & per-app WASAPI sliders, Coding Agents bridge, and drag-and-drop Files shelf.",
      "Native Rust Win32/WinRT backend: fullscreen & maximized window auto-hide with cursor edge-dwell reveal, multi-monitor picker, microphone & camera privacy indicator dots, custom colors, system tray, and local SQLite persistence.",
    ],
  },
];

export default function WhatsNewPage() {
  return (
    <div className="mx-auto max-w-[880px] px-4 py-16 sm:px-8">
      <p className="text-[13.5px] font-medium text-muted">Changelog</p>
      <h1 className="mt-2 text-[40px] leading-[1.08] font-bold tracking-[-0.035em] text-ink sm:text-[52px]">
        What&apos;s new.
      </h1>
      <p className="mt-4 text-[17px] text-ink-2">
        Release history for NaphIsle on Windows.
      </p>

      <div className="mt-12 space-y-8">
        {RELEASES.map((rel) => (
          <article
            key={rel.version}
            className="rounded-[20px] border border-rule bg-white p-7 shadow-[var(--shadow-card)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-obsidian px-3 py-0.5 font-mono text-[12.5px] font-semibold text-white">
                {rel.version}
              </span>
              <span className="text-[13px] text-muted">{rel.date}</span>
            </div>
            <h2 className="mt-4 text-[22px] font-bold tracking-[-0.025em] text-ink">
              {rel.headline}
            </h2>
            <ul className="mt-4 space-y-3 text-[15px] leading-relaxed text-ink-2">
              {rel.highlights.map((item) => (
                <li key={item} className="flex gap-2.5">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ink" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </div>
  );
}
