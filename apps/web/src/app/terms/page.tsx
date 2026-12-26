import type { Metadata } from "next";
import Link from "next/link";
import {
  CheckCircleIcon,
  CloseCircleIcon,
  SquareArrowRightUpIcon,
} from "@solar-icons/react/bold-duotone";
import {
  CREATOR_WEBSITE_URL,
  GITHUB_LICENSE_URL,
  GITHUB_PROFILE_URL,
  GITHUB_REPO_URL,
  LEGAL_LAST_UPDATED,
} from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms & License",
  description:
    "Terms of use and the Bezell Source-Available Personal Use License — free personal use and PR contributions allowed; re-hosting, cloning, and redistribution prohibited.",
  alternates: {
    canonical: "/terms",
  },
};

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-[840px] px-4 py-10 sm:px-8 sm:py-12 lg:py-16">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-muted sm:text-[13.5px]">
          Terms &amp; License
        </p>
        <p className="font-mono text-[12px] text-muted">
          Last updated: {LEGAL_LAST_UPDATED}
        </p>
      </div>

      <h1 className="mt-2 text-[32px] leading-[1.08] font-bold tracking-[-0.035em] text-ink sm:text-[44px] lg:text-[52px]">
        Terms &amp; conditions.
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-ink-2 sm:mt-4 sm:text-[17px]">
        Bezell — including the Windows desktop application, source code,
        companion website, interactive simulator, documentation, and visual
        assets — is published under the{" "}
        <strong className="font-semibold text-ink">
          Bezell Source-Available Personal Use License
        </strong>{" "}
        (Copyright © 2026 Naphier Awalie).
      </p>

      {/* Plain-English Permitted vs Prohibited cards */}
      <div className="mt-7 grid gap-4 sm:mt-10 sm:grid-cols-2 sm:gap-5">
        <div className="rounded-2xl border border-rule bg-white p-5 shadow-[var(--shadow-xs)] sm:p-6">
          <div className="flex items-center gap-2 text-[15px] font-bold text-ink">
            <CheckCircleIcon className="h-5 w-5 text-[#1a7f37]" />
            <span>What you can do</span>
          </div>
          <ul className="mt-4 space-y-2.5 text-[14px] leading-relaxed text-ink-2">
            <li>
              Download and run official releases of Bezell 100% free of charge
              for personal, non-commercial use.
            </li>
            <li>Read, inspect, and audit every line of source code.</li>
            <li>
              Clone and compile Bezell locally for your own personal,
              non-commercial use.
            </li>
            <li>
              Fork the official repository strictly to submit Pull Requests,
              bug fixes, or improvements back to Bezell.
            </li>
          </ul>
        </div>

        <div className="rounded-2xl border border-rule bg-white p-5 shadow-[var(--shadow-xs)] sm:p-6">
          <div className="flex items-center gap-2 text-[15px] font-bold text-ink">
            <CloseCircleIcon className="h-5 w-5 text-[#c9342d]" />
            <span>What is prohibited</span>
          </div>
          <ul className="mt-4 space-y-2.5 text-[14px] leading-relaxed text-ink-2">
            <li>
              Copying, hosting, deploying, or publishing Bezell, this website,
              or the interactive simulator on another server or domain.
            </li>
            <li>
              Redistributing, mirroring, repackaging, or publishing compiled
              binaries, installers, or source bundles.
            </li>
            <li>
              Rebranding, white-labeling, or presenting Bezell or substantial
              portions of its code or UI as your own product.
            </li>
            <li>
              Selling, licensing, monetizing, or using Bezell for commercial
              distribution or competing products without written permission.
            </li>
          </ul>
        </div>
      </div>

      {/* Detailed Terms Sections */}
      <section className="mt-9 space-y-3.5 sm:mt-12 sm:space-y-4">
        <h2 className="text-[19px] font-bold tracking-[-0.02em] text-ink sm:text-[22px]">
          1. Software license scope
        </h2>
        <p className="text-[15px] leading-relaxed text-ink-2">
          Subject to compliance with these terms, Naphier Awalie grants you a
          non-exclusive, revocable, non-transferable license to use Bezell for
          personal, non-commercial purposes as described above. Any rights not
          expressly granted are reserved. You can inspect the authoritative{" "}
          <a
            href={GITHUB_LICENSE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-ink underline decoration-black/25 underline-offset-4 hover:decoration-black"
          >
            <span>LICENSE file on GitHub</span>
            <SquareArrowRightUpIcon className="h-3.5 w-3.5" />
          </a>
          .
        </p>
      </section>

      <section className="mt-8 space-y-3.5 border-t border-rule pt-7 sm:mt-10 sm:space-y-4 sm:pt-8">
        <h2 className="text-[19px] font-bold tracking-[-0.02em] text-ink sm:text-[22px]">
          2. Trademarks &amp; third-party notices
        </h2>
        <p className="text-[15px] leading-relaxed text-ink-2">
          All rights, title, and interest in the &ldquo;Bezell&rdquo; name,
          logo, icons, screenshots, and brand identity remain the exclusive
          property of Naphier Awalie. Nothing in these terms grants permission
          to use these marks without prior written consent.
        </p>
        <p className="text-[15px] leading-relaxed text-ink-2">
          Bezell is an independent Windows utility and is not affiliated with,
          endorsed by, or sponsored by Apple Inc., Microsoft Corporation,
          Spotify, Google, or any other third-party brand mentioned on this
          site.
        </p>
      </section>

      <section className="mt-8 space-y-3.5 border-t border-rule pt-7 sm:mt-10 sm:space-y-4 sm:pt-8">
        <h2 className="text-[19px] font-bold tracking-[-0.02em] text-ink sm:text-[22px]">
          3. Website use, feedback &amp; contributions
        </h2>
        <ul className="list-disc space-y-2.5 pl-5 text-[15px] leading-relaxed text-ink-2">
          <li>
            You agree to use this website and interactive simulator lawfully and
            not to scrape, mirror, re-host, or disrupt the service or submit
            automated spam through the feedback tools.
          </li>
          <li>
            By submitting a Pull Request or code contribution to the{" "}
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-ink underline decoration-black/25 underline-offset-4 hover:decoration-black"
            >
              official Bezell repository
            </a>
            , you agree that your contribution may be incorporated into Bezell
            under the Bezell Source-Available Personal Use License.
          </li>
          <li>
            Suggestions, feature requests, and ideas shared via Support or
            GitHub Issues may be adopted into Bezell without obligation or
            compensation.
          </li>
        </ul>
      </section>

      <section className="mt-8 space-y-3.5 border-t border-rule pt-7 sm:mt-10 sm:space-y-4 sm:pt-8">
        <h2 className="text-[19px] font-bold tracking-[-0.02em] text-ink sm:text-[22px]">
          4. Disclaimer of warranty &amp; limitation of liability
        </h2>
        <p className="rounded-2xl border border-rule bg-paper-2 p-5 text-[14px] leading-relaxed text-ink-2">
          THE SOFTWARE AND THIS WEBSITE ARE PROVIDED &ldquo;AS IS&rdquo;,
          WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT
          LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR
          PURPOSE, AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHOR OR
          COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES, OR OTHER LIABILITY,
          WHETHER IN AN ACTION OF CONTRACT, TORT, OR OTHERWISE, ARISING FROM,
          OUT OF, OR IN CONNECTION WITH THE SOFTWARE, WEBSITE, OR THE USE OR
          OTHER DEALINGS IN THE SOFTWARE.
        </p>
      </section>

      <section className="mt-8 space-y-3.5 border-t border-rule pt-7 sm:mt-10 sm:space-y-4 sm:pt-8">
        <h2 className="text-[19px] font-bold tracking-[-0.02em] text-ink sm:text-[22px]">
          5. Updates &amp; permission requests
        </h2>
        <p className="text-[15px] leading-relaxed text-ink-2">
          We may update these terms as Bezell evolves, updating the date at
          the top of this page. For written permission requests, commercial
          licensing inquiries, or legal questions, contact Naphier Awalie via{" "}
          <a
            href={GITHUB_PROFILE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-ink underline decoration-black/25 underline-offset-4 hover:decoration-black"
          >
            GitHub (@naphiertech)
          </a>{" "}
          or{" "}
          <a
            href={CREATOR_WEBSITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-ink underline decoration-black/25 underline-offset-4 hover:decoration-black"
          >
            naphierawalie.tech
          </a>
          . See also our{" "}
          <Link
            href="/privacy"
            className="font-medium text-ink underline decoration-black/25 underline-offset-4 hover:decoration-black"
          >
            Privacy Policy
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
