import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT_DIR = path.resolve(__dirname, "..");

// Strict SemVer 2.0.0: MAJOR.MINOR.PATCH with optional -prerelease and +build
const SEMVER_RE =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

export function normalizeReleaseVersion(rawVersion) {
  if (typeof rawVersion !== "string") {
    return { ok: false, error: "Expected a version string (e.g. 1.0.0 or v1.0.0)." };
  }

  const trimmed = rawVersion.trim();
  if (!trimmed) {
    return { ok: false, error: "Version string must not be empty." };
  }

  const stripped = trimmed.startsWith("v") ? trimmed.slice(1) : trimmed;
  if (!SEMVER_RE.test(stripped)) {
    return {
      ok: false,
      error: `Invalid semantic version "${trimmed}". Expected MAJOR.MINOR.PATCH (optional leading "v", pre-release, or build metadata).`,
    };
  }

  return { ok: true, version: stripped };
}

export function extractCargoPackageVersion(tomlContent) {
  let inPackageSection = false;
  const lines = tomlContent.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const sectionMatch = line.match(/^\[([^\]]+)\]\s*(?:#.*)?$/);
    if (sectionMatch) {
      inPackageSection = sectionMatch[1].trim() === "package";
      continue;
    }

    if (inPackageSection) {
      const versionMatch = line.match(
        /^version\s*=\s*"([^"]+)"\s*(?:#.*)?$/
      );
      if (versionMatch) {
        return versionMatch[1];
      }
    }
  }

  return null;
}

const MANIFEST_SPECS = [
  {
    file: "apps/desktop/src-tauri/tauri.conf.json",
    readVersion(filePath) {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
      return typeof parsed.version === "string" ? parsed.version : null;
    },
  },
  {
    file: "apps/desktop/src-tauri/Cargo.toml",
    readVersion(filePath) {
      const content = fs.readFileSync(filePath, "utf8");
      return extractCargoPackageVersion(content);
    },
  },
  {
    file: "package.json",
    readVersion(filePath) {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
      return typeof parsed.version === "string" ? parsed.version : null;
    },
  },
];

function formatTable(expected, results) {
  const rows = [
    ["Manifest", "Expected", "Actual", "Status"],
    ...results.map((r) => [
      r.file,
      expected,
      r.actual ?? (r.error ? `<error: ${r.error}>` : "<missing>"),
      r.matches ? "OK" : "MISMATCH",
    ]),
  ];

  const widths = rows[0].map((_, col) =>
    Math.max(...rows.map((row) => row[col].length))
  );

  const formatRow = (row) =>
    row.map((cell, col) => cell.padEnd(widths[col])).join("  ");

  const separator = widths.map((w) => "-".repeat(w)).join("  ");
  return [formatRow(rows[0]), separator, ...rows.slice(1).map(formatRow)].join(
    "\n"
  );
}

export function verifyReleaseVersion(rawVersion, options = {}) {
  const rootDir = options.rootDir ?? DEFAULT_ROOT_DIR;
  const normalized = normalizeReleaseVersion(rawVersion);
  if (!normalized.ok) {
    return {
      ok: false,
      expected: null,
      error: normalized.error,
      results: [],
      report: `Release version check failed: ${normalized.error}`,
    };
  }

  const expected = normalized.version;
  const results = MANIFEST_SPECS.map((spec) => {
    const absPath = path.join(rootDir, spec.file);
    try {
      const actual = spec.readVersion(absPath);
      return {
        file: spec.file,
        actual,
        matches: actual === expected,
      };
    } catch (err) {
      return {
        file: spec.file,
        actual: null,
        matches: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  });

  const mismatches = results.filter((r) => !r.matches);
  const ok = mismatches.length === 0;
  const table = formatTable(expected, results);
  const header = ok
    ? `Release version ${expected} verified across all ${results.length} manifests.`
    : `Release version mismatch for expected ${expected} (${mismatches.length} mismatched: ${mismatches.map((m) => m.file).join(", ")}):`;

  return {
    ok,
    expected,
    results,
    report: `${header}\n${table}`,
  };
}

function isDirectCliInvocation() {
  if (!process.argv[1]) return false;
  return (
    path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
  );
}

if (isDirectCliInvocation()) {
  const rawArg = process.argv[2];
  if (!rawArg) {
    console.error("Usage: node scripts/verify-release-version.mjs <version>");
    process.exit(1);
  }

  const result = verifyReleaseVersion(rawArg);
  if (result.ok) {
    console.log(result.report);
    process.exit(0);
  } else {
    console.error(result.report);
    process.exit(1);
  }
}
