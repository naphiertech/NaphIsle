import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  normalizeReleaseVersion,
  verifyReleaseVersion,
} from "./verify-release-version.mjs";

function replaceCargoPackageVersion(cargoToml, nextVersion) {
  const lines = cargoToml.split(/\r?\n/);
  let inPackage = false;
  let replaced = false;

  const updated = lines.map((line) => {
    const trimmed = line.trim();
    if (/^\[/.test(trimmed)) {
      inPackage = trimmed === "[package]";
      return line;
    }
    if (inPackage && !replaced && /^version\s*=\s*"[^"]*"/.test(trimmed)) {
      replaced = true;
      return line.replace(/version\s*=\s*"[^"]*"/, `version = "${nextVersion}"`);
    }
    return line;
  });

  if (!replaced) {
    throw new Error("Could not locate [package] version in Cargo.toml.");
  }

  return updated.join(cargoToml.includes("\r\n") ? "\r\n" : "\n");
}

function replaceJsonTopLevelVersion(jsonText, nextVersion, fileLabel) {
  const updated = jsonText.replace(
    /("version"\s*:\s*")([^"]+)(")/,
    `$1${nextVersion}$3`,
  );
  if (updated === jsonText) {
    const parsed = JSON.parse(jsonText);
    if (parsed.version === nextVersion) {
      return jsonText;
    }
    throw new Error(`Could not locate "version" field in ${fileLabel}.`);
  }
  return updated;
}

export function bumpReleaseVersion(rawNextVersion, repoRoot = process.cwd()) {
  const normalized = normalizeReleaseVersion(rawNextVersion);
  if (!normalized.ok) {
    throw new Error(
      `Invalid SemVer version "${rawNextVersion ?? ""}": ${normalized.error}`,
    );
  }
  const nextVersion = normalized.version;

  const rootPkgPath = path.join(repoRoot, "package.json");
  const cargoTomlPath = path.join(repoRoot, "apps/desktop/src-tauri/Cargo.toml");
  const tauriConfPath = path.join(
    repoRoot,
    "apps/desktop/src-tauri/tauri.conf.json",
  );

  const nextRootPkg = replaceJsonTopLevelVersion(
    fs.readFileSync(rootPkgPath, "utf8"),
    nextVersion,
    "package.json",
  );
  const nextCargoToml = replaceCargoPackageVersion(
    fs.readFileSync(cargoTomlPath, "utf8"),
    nextVersion,
  );
  const nextTauriConf = replaceJsonTopLevelVersion(
    fs.readFileSync(tauriConfPath, "utf8"),
    nextVersion,
    "apps/desktop/src-tauri/tauri.conf.json",
  );

  fs.writeFileSync(rootPkgPath, nextRootPkg, "utf8");
  fs.writeFileSync(cargoTomlPath, nextCargoToml, "utf8");
  fs.writeFileSync(tauriConfPath, nextTauriConf, "utf8");

  const verification = verifyReleaseVersion(nextVersion, { rootDir: repoRoot });
  if (!verification.ok) {
    throw new Error(
      `Post-bump verification failed:\n${verification.report}`,
    );
  }

  return {
    version: nextVersion,
    tag: `v${nextVersion}`,
    files: [
      "package.json",
      "apps/desktop/src-tauri/Cargo.toml",
      "apps/desktop/src-tauri/tauri.conf.json",
    ],
  };
}

function runCli() {
  const arg = process.argv[2];
  if (!arg || arg === "--help" || arg === "-h") {
    console.log("Usage: pnpm release:bump <version>   (e.g. pnpm release:bump 1.1.0)");
    process.exit(arg ? 0 : 1);
  }

  try {
    const result = bumpReleaseVersion(arg);
    console.log(`Bumped NaphIsle to ${result.version} across:`);
    for (const f of result.files) {
      console.log(`  - ${f}`);
    }
    console.log("");
    console.log("Next steps to publish:");
    console.log(`  git add package.json apps/desktop/src-tauri/Cargo.toml apps/desktop/src-tauri/tauri.conf.json`);
    console.log(`  git commit -m "chore(release): bump version to ${result.tag}"`);
    console.log(`  git push origin main`);
    console.log(`  git tag ${result.tag}; git push origin ${result.tag}`);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  runCli();
}
