import {
  Pulse2Icon as Activity,
  AlarmIcon as Alarm,
  BellIcon as Bell,
  ClipboardListIcon as ClipboardList,
  CloudSunIcon as CloudSun,
  GlobalIcon as Globe,
  PowerIcon as Power,
  Tuning2Icon as Sliders,
  StarsIcon as Sparkles,
  NotesIcon as StickyNote,
} from "@solar-icons/react/bold-duotone";

const ITEMS = [
  {
    icon: Alarm,
    title: "Focus Timer & Zen Mode",
    body: "Pomodoro intervals, Stopwatch with laps, ambient noise, and a gentle screen-dim overlay for deep work.",
  },
  {
    icon: Power,
    title: "Quick Controls & Eyedropper",
    body: "Keep-Awake presets, display brightness, Wi-Fi/Bluetooth toggles, snip, lock, sleep, and live screen color picker.",
  },
  {
    icon: CloudSun,
    title: "Keyless Weather",
    body: "Local Open-Meteo forecast with 5-hour strip, °C/°F toggle, SQLite caching, and optional closed-pill temp.",
  },
  {
    icon: Activity,
    title: "System Vitals",
    body: "On-demand CPU, RAM, and network sparklines with top processes and 2-step safe End Task.",
  },
  {
    icon: ClipboardList,
    title: "Clipboard history",
    body: "Copy anything again in one click — text, links, full-resolution screenshots, and files.",
  },
  {
    icon: StickyNote,
    title: "Notes",
    body: "A scratchpad with interactive checklists that saves itself locally as you type.",
  },
  {
    icon: Globe,
    title: "World clock",
    body: "Your time and saved world cities, one click away in natural tabular digits.",
  },
  {
    icon: Sliders,
    title: "Volume Mixer",
    body: "Master rotary dial, output device switcher, and per-app Windows audio sliders.",
  },
  {
    icon: Bell,
    title: "Follows Windows",
    body: "Respects Focus Assist and Do Not Disturb so alerts never interrupt deep work.",
  },
];

export function EverydayGrid() {
  return (
    <section className="relative overflow-x-clip border-t border-rule bg-gradient-to-b from-paper via-paper-2 to-[#f7f8fa] py-24 sm:py-28">
      {/* Subtle architectural orbital hairline behind the card matrix */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1200 720"
        fill="none"
        className="pointer-events-none absolute top-1/2 left-1/2 hidden h-[680px] w-[1240px] -translate-x-1/2 -translate-y-1/2 lg:block"
      >
        <ellipse
          cx="760"
          cy="360"
          rx="420"
          ry="290"
          transform="rotate(-11 760 360)"
          stroke="rgba(17, 18, 22, 0.07)"
          strokeWidth="1.15"
        />
      </svg>

      <div className="relative mx-auto max-w-[1320px] px-4 sm:px-8 lg:px-11">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[minmax(270px,340px)_minmax(0,1fr)] lg:gap-14">
          {/* Left editorial column */}
          <div className="flex flex-col items-start text-left">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-white px-3.5 py-1 text-[12px] font-medium text-ink-2 shadow-[var(--shadow-xs)]">
              <Sparkles className="h-3.5 w-3.5 text-ink" />
              <span>Features</span>
            </span>

            <h2 className="mt-6 text-[36px] leading-[1.06] font-bold tracking-[-0.04em] text-ink sm:text-[46px]">
              And the everyday
              <span className="block font-semibold text-muted italic">
                things
              </span>
            </h2>

            <p className="mt-5 max-w-[300px] text-[15.5px] leading-[1.6] text-ink-2">
              Small tools. Big help. Everything you need to stay productive and
              focused on Windows.
            </p>

            <div
              aria-hidden="true"
              className="mt-7 h-[1.5px] w-16 rounded-full bg-gradient-to-r from-ink via-ink/35 to-transparent"
            />
          </div>

          {/* Right 3x3 tactile card matrix */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.title}
                  className="group flex flex-col rounded-[20px] border border-rule bg-white/94 p-5 shadow-[var(--shadow-card)] backdrop-blur-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#cfd2da] hover:bg-white hover:shadow-[var(--shadow-elevated)]"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-rule bg-paper text-ink shadow-[var(--shadow-xs)] transition-colors duration-200 group-hover:bg-white">
                    <Icon className="h-[18px] w-[18px]" />
                  </div>
                  <h3 className="mt-4 text-[15px] font-semibold tracking-[-0.02em] text-ink">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-[13.5px] leading-[1.55] text-muted">
                    {item.body}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
