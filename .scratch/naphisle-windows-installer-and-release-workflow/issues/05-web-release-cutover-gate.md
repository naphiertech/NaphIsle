Status: ready-for-agent
Blocked by: none

# 05 — Website v1.0.0 Cutover Gate (/download & /whats-new)

## Spec Reference
- `.scratch/naphisle-windows-installer-and-release-workflow/spec.md` (Section 5: Website v1.0.0 Cutover — Post-Release Publishing; User Stories 9 & 11)
- Exploration notes: `C:\Users\NaphierNODE\.gemini\antigravity\brain\422cef02-7982-40ff-9292-d4fad9fb681a\scratch\installer-exploration.md`

## Scope
Per Spec Section 5 and project policy (never show broken `v1.0.0` download links or premature version badges before the Draft GitHub Release is actually published):

1. Release config & pure URL builder (`apps/web/src/lib/site.ts`, `apps/web/src/lib/release.ts`, `apps/web/src/lib/release.test.mjs`):
   - Add `PUBLISHED_RELEASE_VERSION: string | null = null` (plus optional `NEXT_PUBLIC_RELEASE_VERSION` env override if desired, defaulting to `null`) in `apps/web/src/lib/site.ts` with a clear 1-line comment explaining that flipping this to `"1.0.0"` after publishing the `v1.0.0` GitHub Release atomically activates live downloads on `/download` and `/whats-new`.
   - Create self-contained `apps/web/src/lib/release.ts` (zero extensionless relative TS imports so Node `--test` executes it directly, same pattern as `feedback-validation.ts`) exporting `getReleaseAssets(version: string | null, repoUrl?: string)`:
     - When `version` is `null` or blank: returns `{ published: false, ... }`.
     - When `version` is e.g. `"1.0.0"` (or `"v1.0.0"`): normalizes to `"1.0.0"`, tag `"v1.0.0"`, and returns exact Tauri v2 Windows artifact filenames and URLs:
       - `exeFilename`: `NaphIsle_1.0.0_x64-setup.exe`
       - `msiFilename`: `NaphIsle_1.0.0_x64_en-US.msi`
       - `checksumsFilename`: `SHA256SUMS.txt`
       - `exeUrl`: `${repoUrl}/releases/download/v1.0.0/NaphIsle_1.0.0_x64-setup.exe`
       - `msiUrl`: `${repoUrl}/releases/download/v1.0.0/NaphIsle_1.0.0_x64_en-US.msi`
       - `checksumsUrl`: `${repoUrl}/releases/download/v1.0.0/SHA256SUMS.txt`
       - `releaseUrl`: `${repoUrl}/releases/tag/v1.0.0`
       - `verifyCommand`: `Get-FileHash .\\NaphIsle_1.0.0_x64-setup.exe -Algorithm SHA256`
   - Write TDD unit tests in `apps/web/src/lib/release.test.mjs` covering `null`, `"1.0.0"`, `"v1.0.0"`, invalid version strings, and exact filename/URL/PowerShell command formats.
2. `/download` page (`apps/web/src/app/download/page.tsx`):
   - Read `getReleaseAssets(PUBLISHED_RELEASE_VERSION, GITHUB_REPO_URL)`.
   - When `published === false` (current pre-release default): preserve the honest *"Windows Installer — Coming Soon"* state (zero broken links, zero premature `v1.0.0` badge).
   - When `published === true`:
     - Primary card shows `Windows x64 · v1.0.0`, primary CTA `Download NaphIsle v1.0.0 (.exe)` linking to `exeUrl`, secondary row with `MSI Installer (.msi)` (`msiUrl`) and `SHA256SUMS.txt` (`checksumsUrl`).
     - Keep **Compile Locally** card beside it.
     - Render a compact, calm **Verify download & Windows SmartScreen** disclosure card with the exact 1-line PowerShell `Get-FileHash` command and clear explanation of why unsigned community releases show *"More info → Run anyway"*.
3. `/whats-new` page (`apps/web/src/app/whats-new/page.tsx`):
   - Read `getReleaseAssets(PUBLISHED_RELEASE_VERSION, GITHUB_REPO_URL)`.
   - When `published === false`: preserve `"First Release · Coming Soon"`.
   - When `published === true`: display the official `v1.0.0` badge, release date, direct link to `releaseUrl`, and direct download link to `/download`.

## Acceptance Criteria
- `node --test apps/web/src/lib/release.test.mjs` passes.
- `pnpm -r typecheck` and `pnpm build:web` pass cleanly.
- Default build (`PUBLISHED_RELEASE_VERSION = null`) renders zero broken download links and zero premature `v1.0.0` badges; flipping the single constant activates the complete Spec Section 5 experience.
