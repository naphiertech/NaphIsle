import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { bumpReleaseVersion } from "./bump-version.mjs";
import { verifyReleaseVersion } from "./verify-release-version.mjs";

function createFixtureRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naphisle-bump-"));
  fs.mkdirSync(path.join(dir, "apps/desktop/src-tauri"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({ name: "naphisle", version: "1.0.0" }, null, 2) + "\n",
  );
  fs.writeFileSync(
    path.join(dir, "apps/desktop/src-tauri/tauri.conf.json"),
    JSON.stringify({ productName: "NaphIsle", version: "1.0.0" }, null, 2) + "\n",
  );
  fs.writeFileSync(
    path.join(dir, "apps/desktop/src-tauri/Cargo.toml"),
    `[package]\nname = "naphisle"\nversion = "1.0.0"\n\n[dependencies]\nserde = { version = "1" }\n`,
  );
  return dir;
}

test("bumpReleaseVersion updates all 3 manifests cleanly and passes verifyReleaseVersion", () => {
  const dir = createFixtureRepo();
  try {
    const res = bumpReleaseVersion("v1.1.0", dir);
    assert.equal(res.version, "1.1.0");
    assert.equal(res.tag, "v1.1.0");

    const check = verifyReleaseVersion("v1.1.0", { rootDir: dir });
    assert.equal(check.ok, true);

    // Ensure dependency versions in Cargo.toml were NOT touched
    const cargo = fs.readFileSync(
      path.join(dir, "apps/desktop/src-tauri/Cargo.toml"),
      "utf8",
    );
    assert.match(cargo, /serde = \{ version = "1" \}/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("bumpReleaseVersion rejects invalid SemVer strings without mutating files", () => {
  const dir = createFixtureRepo();
  try {
    assert.throws(() => bumpReleaseVersion("not-a-version", dir));
    assert.equal(verifyReleaseVersion("1.0.0", { rootDir: dir }).ok, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
