import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const tauriDir = path.join(repoRoot, "apps", "desktop", "src-tauri");
const iconsDir = path.join(tauriDir, "icons");

const EXPECTED_BMPS = [
  { file: "nsis-sidebar.bmp", width: 164, height: 314 },
  { file: "nsis-header.bmp", width: 150, height: 57 },
  { file: "wix-dialog.bmp", width: 493, height: 312 },
  { file: "wix-banner.bmp", width: 493, height: 58 },
];

function parseBmpHeader(buffer) {
  assert.ok(buffer.length >= 54, "BMP file must be at least 54 bytes");
  const signature = buffer.subarray(0, 2).toString("ascii");
  const pixelOffset = buffer.readUInt32LE(10);
  const dibHeaderSize = buffer.readUInt32LE(14);
  const width = buffer.readInt32LE(18);
  const rawHeight = buffer.readInt32LE(22);
  const planes = buffer.readUInt16LE(26);
  const bitsPerPixel = buffer.readUInt16LE(28);
  const compression = buffer.readUInt32LE(30);
  return {
    signature,
    pixelOffset,
    dibHeaderSize,
    width,
    height: Math.abs(rawHeight),
    planes,
    bitsPerPixel,
    compression,
  };
}

for (const spec of EXPECTED_BMPS) {
  test(`BMP asset ${spec.file} is a valid ${spec.width}x${spec.height} 24-bit uncompressed RGB BMP`, () => {
    const filePath = path.join(iconsDir, spec.file);
    assert.ok(fs.existsSync(filePath), `Missing BMP asset: ${filePath}`);

    const buf = fs.readFileSync(filePath);
    const header = parseBmpHeader(buf);

    assert.equal(header.signature, "BM", `${spec.file}: invalid BMP signature`);
    assert.equal(header.width, spec.width, `${spec.file}: unexpected width`);
    assert.equal(header.height, spec.height, `${spec.file}: unexpected height`);
    assert.equal(header.planes, 1, `${spec.file}: planes must be 1`);
    assert.equal(header.bitsPerPixel, 24, `${spec.file}: must be 24-bit RGB`);
    assert.equal(
      header.compression,
      0,
      `${spec.file}: must be uncompressed BI_RGB (0)`
    );

    const rowStride = Math.ceil((header.width * 3) / 4) * 4;
    const expectedPixelBytes = rowStride * header.height;
    assert.ok(
      buf.length >= header.pixelOffset + expectedPixelBytes,
      `${spec.file}: file truncated (expected at least ${header.pixelOffset + expectedPixelBytes} bytes, got ${buf.length})`
    );
  });
}

test("NSIS installer hooks define safe pre-install/pre-uninstall close and post-uninstall cleanup", () => {
  const hooksPath = path.join(tauriDir, "nsis", "hooks.nsh");
  assert.ok(fs.existsSync(hooksPath), `Missing NSIS hooks file: ${hooksPath}`);

  const content = fs.readFileSync(hooksPath, "utf8");

  // Shared helper macro closes running naphisle.exe cleanly (graceful, brief wait, then force fallback)
  const stopHelperMatch = content.match(
    /!macro\s+NaphIsleStopRunningApp\b([\s\S]*?)!macroend/
  );
  assert.ok(stopHelperMatch, "Missing !macro NaphIsleStopRunningApp");
  const stopHelperBody = stopHelperMatch[1];
  assert.match(
    stopHelperBody,
    /taskkill\s+\/IM\s+naphisle\.exe\s+\/T/i,
    "NaphIsleStopRunningApp must gracefully terminate naphisle.exe"
  );
  assert.match(
    stopHelperBody,
    /\bSleep\s+350\b/,
    "NaphIsleStopRunningApp must pause briefly between graceful and forced termination"
  );
  assert.match(
    stopHelperBody,
    /taskkill\s+\/F\s+\/IM\s+naphisle\.exe\s+\/T/i,
    "NaphIsleStopRunningApp must include a forced taskkill /F fallback for naphisle.exe"
  );

  // Both pre-install and pre-uninstall invoke the shared stop macro before CheckIfAppIsRunning
  const preInstallMatch = content.match(
    /!macro\s+NSIS_HOOK_PREINSTALL\b([\s\S]*?)!macroend/
  );
  assert.ok(preInstallMatch, "Missing !macro NSIS_HOOK_PREINSTALL");
  assert.match(
    preInstallMatch[1],
    /!insertmacro\s+NaphIsleStopRunningApp\b/,
    "NSIS_HOOK_PREINSTALL must call !insertmacro NaphIsleStopRunningApp"
  );

  const preUninstallMatch = content.match(
    /!macro\s+NSIS_HOOK_PREUNINSTALL\b([\s\S]*?)!macroend/
  );
  assert.ok(preUninstallMatch, "Missing !macro NSIS_HOOK_PREUNINSTALL");
  assert.match(
    preUninstallMatch[1],
    /!insertmacro\s+NaphIsleStopRunningApp\b/,
    "NSIS_HOOK_PREUNINSTALL must call !insertmacro NaphIsleStopRunningApp"
  );

  // Post-uninstall hook guards against upgrades, removes autostart registry value,
  // honors Tauri's default-unchecked DeleteAppDataCheckboxState, deletes only known
  // NaphIsle data files, and never blocks on a duplicate MessageBox
  const postUninstallMatch = content.match(
    /!macro\s+NSIS_HOOK_POSTUNINSTALL\b([\s\S]*?)!macroend/
  );
  assert.ok(postUninstallMatch, "Missing !macro NSIS_HOOK_POSTUNINSTALL");
  const postUninstallBody = postUninstallMatch[1];
  assert.match(
    postUninstallBody,
    /\$\{If\}\s+\$UpdateMode\s*<>\s*1/,
    "NSIS_HOOK_POSTUNINSTALL must guard cleanup with ${If} $UpdateMode <> 1"
  );
  assert.match(
    postUninstallBody,
    /DeleteRegValue\s+HKCU\s+"Software\\Microsoft\\Windows\\CurrentVersion\\Run"\s+"NaphIsle"/,
    "NSIS_HOOK_POSTUNINSTALL must remove HKCU Run\\NaphIsle autostart entry"
  );
  assert.match(
    postUninstallBody,
    /\$\{If\}\s+\$DeleteAppDataCheckboxState\s*=\s*1/,
    "NSIS_HOOK_POSTUNINSTALL must gate user-data deletion on ${If} $DeleteAppDataCheckboxState = 1"
  );
  for (const expectedDelete of [
    'Delete "$LOCALAPPDATA\\NaphIsle\\naphisle.db"',
    'Delete "$LOCALAPPDATA\\NaphIsle\\naphisle.db-wal"',
    'Delete "$LOCALAPPDATA\\NaphIsle\\naphisle.db-shm"',
    'Delete "$LOCALAPPDATA\\NaphIsle\\settings.json"',
    'Delete "$LOCALAPPDATA\\NaphIsle\\settings.json.tmp"',
    'RMDir /r "$LOCALAPPDATA\\NaphIsle\\clipboard-images"',
    'RMDir "$LOCALAPPDATA\\NaphIsle"',
  ]) {
    assert.ok(
      postUninstallBody.includes(expectedDelete),
      `NSIS_HOOK_POSTUNINSTALL must contain: ${expectedDelete}`
    );
  }
  assert.doesNotMatch(
    postUninstallBody,
    /RMDir\s+\/r\s+"\$LOCALAPPDATA\\NaphIsle"\s*$/m,
    "NSIS_HOOK_POSTUNINSTALL must not recursively delete the entire $LOCALAPPDATA\\NaphIsle directory"
  );
  assert.doesNotMatch(
    content,
    /\bMessageBox\b/i,
    "NSIS hooks must not spawn a blocking MessageBox (use Tauri's built-in Delete app data checkbox)"
  );
});

test("tauri.conf.json defines complete Tauri v2 Windows installer metadata and preserves security invariants", () => {
  const confPath = path.join(tauriDir, "tauri.conf.json");
  const conf = JSON.parse(fs.readFileSync(confPath, "utf8"));

  // Core identity & CSP preserved
  assert.equal(conf.productName, "NaphIsle");
  assert.equal(conf.version, "1.0.0");
  assert.equal(conf.identifier, "dev.naphisle.desktop");
  assert.equal(
    conf.app?.security?.csp,
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self' ipc: http://ipc.localhost https://ipc.localhost http://127.0.0.1:*; media-src 'self' data: blob:"
  );

  // Bundle metadata
  const bundle = conf.bundle;
  assert.equal(bundle.active, true);
  assert.deepEqual(bundle.targets, ["nsis", "msi"]);
  assert.equal(bundle.publisher, "Naphier Awalie");
  assert.equal(bundle.copyright, "Copyright © 2026 Naphier Awalie");
  assert.equal(bundle.category, "Utility");
  assert.ok(
    typeof bundle.shortDescription === "string" &&
      bundle.shortDescription.trim().length > 0,
    "bundle.shortDescription must be non-empty"
  );
  assert.ok(
    typeof bundle.longDescription === "string" &&
      bundle.longDescription.trim().length > 0,
    "bundle.longDescription must be non-empty"
  );
  assert.equal(bundle.licenseFile, "../../../LICENSE");
  assert.ok(
    fs.existsSync(path.resolve(tauriDir, bundle.licenseFile)),
    "bundle.licenseFile must resolve to root LICENSE"
  );

  // Windows WebView2 & installers
  const win = bundle.windows;
  assert.ok(win, "bundle.windows must be defined");
  assert.equal(win.webviewInstallMode?.type, "downloadBootstrapper");

  // NSIS config
  const nsis = win.nsis;
  assert.ok(nsis, "bundle.windows.nsis must be defined");
  assert.equal(nsis.installMode, "currentUser");
  assert.equal(nsis.compression, "lzma");
  assert.equal(nsis.displayLanguageSelector, false);
  assert.equal(nsis.sidebarImage, "icons/nsis-sidebar.bmp");
  assert.equal(nsis.headerImage, "icons/nsis-header.bmp");
  assert.equal(nsis.installerIcon, "icons/icon.ico");
  assert.equal(nsis.installerHooks, "nsis/hooks.nsh");
  assert.equal(
    "license" in nsis,
    false,
    "bundle.windows.nsis must not declare invalid Tauri v2 key 'license'"
  );
  for (const rel of [
    nsis.sidebarImage,
    nsis.headerImage,
    nsis.installerIcon,
    nsis.installerHooks,
  ]) {
    assert.ok(
      fs.existsSync(path.resolve(tauriDir, rel)),
      `NSIS referenced path does not exist: ${rel}`
    );
  }

  // WiX config
  const wix = win.wix;
  assert.ok(wix, "bundle.windows.wix must be defined");
  assert.equal(wix.bannerPath, "icons/wix-banner.bmp");
  assert.equal(wix.dialogImagePath, "icons/wix-dialog.bmp");
  assert.equal(
    "license" in wix,
    false,
    "bundle.windows.wix must not declare invalid Tauri v2 key 'license'"
  );
  for (const rel of [wix.bannerPath, wix.dialogImagePath]) {
    assert.ok(
      fs.existsSync(path.resolve(tauriDir, rel)),
      `WiX referenced path does not exist: ${rel}`
    );
  }
});
