import test from "node:test";
import assert from "node:assert/strict";
import {
  buildFeedbackPayload,
  countWords,
  createInitialFeedbackDrafts,
  isGibberishWord,
  MAX_FEEDBACK_WORDS,
  validateFeedbackDraft,
  validateLongText,
  validateOptionalName,
  validateSubject,
} from "./feedback-validation.ts";

test("rejects keyboard mashes and random letters including sadafgasd", () => {
  const badWords = [
    "sadafgasd",
    "asdfghjkl",
    "qwertyuiop",
    "zxcvbnm",
    "aaaaaaa",
    "dgsfgsdfg",
    "asdasdasd",
    "bcdfghjkl",
    "lkjhgfdsa",
    "a9s8d7f6g",
    "qwerty",
    "fghjkl",
    "askdjfh",
    "zxvczxcv",
    "kjhgkjhg",
    "afsdgfsd",
    "sadasdas",
    "gfdasgfd",
  ];
  for (const word of badWords) {
    assert.equal(isGibberishWord(word), true, `Expected gibberish: ${word}`);
  }
});

test("accepts real English words, single-row valid words, technical terms, and non-Latin text", () => {
  const goodWords = [
    "flash",
    "glass",
    "report",
    "output",
    "pretty",
    "proper",
    "typewriter",
    "windows",
    "display",
    "settings",
    "WinRT",
    "WASAPI",
    "SMTC",
    "SQLite",
    "%LOCALAPPDATA%\\NaphIsle",
    "Alt+Shift+N",
    "127.0.0.1",
    "x64",
    "ARM64",
    "360Hz",
    "naphisle.exe",
    "https://github.com/naphiertech/NaphIsle",
    "Spotify",
    "YouTube",
    "strengths",
    "thoughts",
    "brightness",
    "background",
    "feedback",
    "workflow",
    "click-through",
    "lightweight",
    "keyboard",
    "clipboard",
    "bluetooth",
    "download",
    "fullscreen",
    "worldwide",
    "handshake",
    "dashboard",
    "subscribe",
    "abstract",
    "こんにちは",
  ];
  for (const word of goodWords) {
    assert.equal(isGibberishWord(word), false, `False positive on: ${word}`);
  }
});

test("enforces 500-word ceiling and minimum word counts", () => {
  const realisticSentences =
    "When I dock NaphIsle to the top edge of my primary monitor on Windows 11 and open Chrome in maximized mode, the notch collapses cleanly into the edge sensor. If a Spotify track starts playing or a notification arrives from Discord, the island peeks down smoothly without stealing window focus. However, after switching my display scaling from 100% to 125% in Windows Settings, the concave ears sit one pixel lower until I click Re-anchor Island from the tray menu. ";
  // Build a realistic 500-word report
  const baseWords = realisticSentences.trim().split(/\s+/);
  const words500 = [];
  for (let i = 0; i < 500; i += 1) {
    words500.push(baseWords[i % baseWords.length]);
  }
  const exactly500 = words500.join(" ");
  assert.equal(countWords(exactly500), 500);
  // 500 words using a realistic ~65-word vocabulary paragraph (ratio ~0.13 if repeated 7x, so make 2nd paragraph distinct):
  const realisticWords = [
    ...baseWords,
    "Additionally", "switching", "between", "YouTube", "Music", "and", "desktop", "players",
    "works", "reliably", "through", "the", "cross-source", "media", "pills.", "Testing",
    "focus", "timer", "zen", "ambient", "noise", "clipboard", "history", "eyedropper",
    "weather", "city", "forecast", "system", "vitals", "network", "sparkline", "coding",
    "agents", "bridge", "files", "shelf", "global", "shortcut", "Alt+Shift+N", "tray",
    "checkmarks", "keep", "awake", "pause", "clipboard", "auto-hide", "fullscreen",
    "borderless", "games", "camera", "microphone", "privacy", "indicator", "dots",
    "Google", "Meet", "Zoom", "Teams", "local", "SQLite", "storage", "settings", "tabs",
    "appearance", "idle", "slots", "clock", "date", "battery", "stealth", "blank", "mode",
    "fractional", "clarity", "hardware", "HUD", "brightness", "bluetooth", "power", "caps",
    "num", "lock", "directional", "capsule", "spring", "physics", "reduced", "motion",
  ];
  const realistic500 = Array.from({ length: 500 }, (_, i) => realisticWords[i % realisticWords.length]).join(" ");
  assert.equal(countWords(realistic500), 500);
  assert.equal(
    validateLongText(realistic500, { minWords: 8, maxWords: MAX_FEEDBACK_WORDS }).valid,
    true,
  );

  const over501 = `${realistic500} extra`;
  assert.equal(countWords(over501), 501);
  const overRes = validateLongText(over501, { minWords: 8, maxWords: MAX_FEEDBACK_WORDS });
  assert.equal(overRes.valid, false);
  assert.match(overRes.error ?? "", /500 words/);

  const tooShort = validateLongText("Too short bug", { minWords: 8, maxWords: 500 });
  assert.equal(tooShort.valid, false);
  assert.match(tooShort.error ?? "", /at least 8 words/);
});

test("blocks gibberish, symbol spam, and repeated-word spam in subject, name, and message", () => {
  assert.equal(validateOptionalName("sadafgasd").valid, false);
  assert.equal(validateOptionalName("Naphier Awalie").valid, true);
  assert.equal(validateOptionalName("@naphiertech").valid, true);
  assert.equal(validateOptionalName("").valid, true);

  assert.equal(validateSubject("sadafgasd asdfgh qwerty").valid, false);
  assert.equal(validateSubject("Notch overlaps maximized Chrome on 125% DPI").valid, true);

  assert.equal(
    validateLongText("test test test test test test test test test", {
      minWords: 8,
      maxWords: 500,
    }).valid,
    false,
  );
  assert.equal(
    validateLongText("sadafgasd asdfghjkl qwertyuiop zxcvbnm dgsfgsdfg lkjh fdsafdsa asdasd", {
      minWords: 8,
      maxWords: 500,
    }).valid,
    false,
  );
  assert.equal(
    validateLongText("1234567890 !!!!!!! ?????? 9876543210 @@@@@@", {
      minWords: 5,
      maxWords: 500,
    }).valid,
    false,
  );
});

test("validates all 4 category drafts and builds GitHub issue payload", () => {
  const drafts = createInitialFeedbackDrafts();
  drafts.bug.name = "Naphier";
  drafts.bug.subject = "Notch stays hidden after closing fullscreen YouTube";
  drafts.bug.message =
    "When I exit fullscreen YouTube in Chrome on Windows 11 at 125% DPI, the island notch stays tucked for five seconds before reappearing.";
  drafts.bug.expected = "The notch should reappear immediately once fullscreen exits.";

  const errors = validateFeedbackDraft("bug", drafts);
  assert.deepEqual(errors, {});

  const payload = buildFeedbackPayload("bug", drafts);
  assert.equal(payload.label, "bug");
  assert.equal(payload.title, "[Bug] Notch stays hidden after closing fullscreen YouTube");
  assert.match(payload.markdown, /### Bug Report/);
  assert.match(payload.markdown, /### Expected behavior/);
  assert.match(
    payload.githubIssueUrl,
    /^https:\/\/github\.com\/naphiertech\/NaphIsle\/issues\/new\?/,
  );

  drafts.question.subject = "How do I wire Claude Code hooks?";
  drafts.question.message =
    "Where do I find the local hook port in Settings for Claude Code?";
  assert.deepEqual(validateFeedbackDraft("question", drafts), {});
  const qPayload = buildFeedbackPayload("question", drafts);
  assert.equal(qPayload.label, "question");
});
