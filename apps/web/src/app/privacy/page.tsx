export const metadata = {
  title: "Privacy · NaphIsle",
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-[780px] px-4 py-16 sm:px-8">
      <h1 className="text-[40px] leading-[1.08] font-bold tracking-[-0.035em] text-[#111111] sm:text-[52px]">
        Privacy
      </h1>
      <p className="mt-4 text-[17px] leading-relaxed text-[#525252]">
        What NaphIsle shows you stays on your PC. We have no accounts, no
        telemetry, and no remote database of you or of anything NaphIsle displays.
      </p>

      <section className="mt-10 space-y-4">
        <h2 className="text-[22px] font-bold tracking-[-0.02em] text-[#111111]">
          In short
        </h2>
        <ul className="list-disc space-y-3 pl-5 text-[15.5px] leading-relaxed text-[#2e2e2e]">
          <li>
            Your notifications, clipboard history, notes, pinned file paths, and
            settings are saved exclusively in your local Windows user folder (
            <code className="rounded bg-[#f2f2f2] px-1.5 py-0.5 text-[13.5px]">
              %LOCALAPPDATA%\NaphIsle
            </code>
            ).
          </li>
          <li>
            NaphIsle makes zero background analytics or licensing requests. Because
            NaphIsle is free and source-available, no hardware ID or license check is
            ever transmitted.
          </li>
          <li>
            The Coding Agents bridge binds exclusively to{" "}
            <code className="rounded bg-[#f2f2f2] px-1.5 py-0.5 text-[13.5px]">
              127.0.0.1
            </code>{" "}
            (local loopback) so local developer tools can communicate with your
            island without touching the network.
          </li>
          <li>
            Microphone and camera indicator dots read Windows&apos; local
            CapabilityAccessManager registry status only — NaphIsle never opens,
            records, or captures audio or video from your microphone or webcam.
          </li>
        </ul>
      </section>

      <section className="mt-10 space-y-4 border-t border-[#e2e2e2] pt-8">
        <h2 className="text-[22px] font-bold tracking-[-0.02em] text-[#111111]">
          Local storage &amp; deletion
        </h2>
        <p className="text-[15.5px] leading-relaxed text-[#2e2e2e]">
          You can clear clipboard history, notification history, notes, or
          pinned files directly from each widget or delete{" "}
          <code className="rounded bg-[#f2f2f2] px-1.5 py-0.5 text-[13.5px]">
            %LOCALAPPDATA%\NaphIsle
          </code>{" "}
          at any time to wipe all local data completely.
        </p>
      </section>
    </div>
  );
}
