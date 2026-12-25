const DEFAULT_GITHUB_ISSUES_NEW_URL =
  "https://github.com/naphiertech/NaphIsle/issues/new";

export type FeedbackCategoryId = "bug" | "feature" | "idea" | "question";

export interface FeedbackCategoryMeta {
  id: FeedbackCategoryId;
  label: string;
  submitLabel: string;
  githubLabel: string;
  titlePrefix: string;
  minMessageWords: number;
  maxMessageWords: number;
  subjectPlaceholder: string;
  messageLabel: string;
  messagePlaceholder: string;
}

export const MAX_FEEDBACK_WORDS = 500;
export const MAX_EXPECTED_WORDS = 100;
export const MAX_SUBJECT_WORDS = 20;
export const MIN_SUBJECT_WORDS = 3;
export const MAX_NAME_CHARS = 60;

export const FEEDBACK_CATEGORIES: readonly FeedbackCategoryMeta[] = [
  {
    id: "bug",
    label: "Bug report",
    submitLabel: "Open bug report",
    githubLabel: "bug",
    titlePrefix: "[Bug]",
    minMessageWords: 8,
    maxMessageWords: MAX_FEEDBACK_WORDS,
    subjectPlaceholder: "e.g. Notch overlaps maximized Chrome on 125% DPI",
    messageLabel: "What happened & steps to reproduce",
    messagePlaceholder:
      "Describe what you did, what happened, and whether it happens every time...",
  },
  {
    id: "feature",
    label: "Feature request",
    submitLabel: "Open feature request",
    githubLabel: "enhancement",
    titlePrefix: "[Feature]",
    minMessageWords: 8,
    maxMessageWords: MAX_FEEDBACK_WORDS,
    subjectPlaceholder: "e.g. Add per-widget keyboard shortcuts in Settings",
    messageLabel: "Problem to solve & desired behavior",
    messagePlaceholder:
      "Explain the workflow you want to improve and how NaphIsle should behave...",
  },
  {
    id: "idea",
    label: "Idea",
    submitLabel: "Share idea",
    githubLabel: "idea",
    titlePrefix: "[Idea]",
    minMessageWords: 8,
    maxMessageWords: MAX_FEEDBACK_WORDS,
    subjectPlaceholder: "e.g. Subtle waveform tint matching current album art",
    messageLabel: "Describe your idea",
    messagePlaceholder:
      "Share the concept, when it would appear, and why it fits NaphIsle...",
  },
  {
    id: "question",
    label: "General question",
    submitLabel: "Ask question",
    githubLabel: "question",
    titlePrefix: "[Question]",
    minMessageWords: 5,
    maxMessageWords: MAX_FEEDBACK_WORDS,
    subjectPlaceholder: "e.g. How do I wire Claude Code hooks on Windows?",
    messageLabel: "Your question",
    messagePlaceholder:
      "Include any helpful context such as your Windows version or setup step...",
  },
] as const;

export const BUG_AREAS = [
  "Shell, Notch & Auto-Hide",
  "Idle Pill Slots",
  "Now Playing & Media Switching",
  "Clock & World Cities",
  "Focus Timer & Zen Mode",
  "Notes & Checklists",
  "Inbox Notifications",
  "Clipboard History",
  "Volume Mixer",
  "Quick Controls & Eyedropper",
  "Weather",
  "System Vitals",
  "Coding Agents",
  "Files Shelf & Drag-and-Drop",
  "Windows Live HUDs & Privacy Dots",
  "Settings, Hotkey & System Tray",
  "Build / Installer",
] as const;

export const WINDOWS_VERSIONS = [
  "Windows 11 (24H2 or newer)",
  "Windows 11 (22H2 / 23H2)",
  "Windows 10 (1809 – 22H2)",
  "Not sure",
] as const;

export const BUG_SEVERITIES = [
  "Minor visual / polish issue",
  "Annoying — affects daily use",
  "Crash or unusable feature",
] as const;

export const FEATURE_AREAS = [
  "New widget",
  "Existing widget improvement",
  "Shell, notch & motion",
  "Settings, tray & hotkeys",
  "Windows / app integration",
] as const;

export const IDEA_THEMES = [
  "Design & fluid motion",
  "Daily productivity",
  "Developer workflow",
  "Performance & battery",
  "Other",
] as const;

export const QUESTION_TOPICS = [
  "Installing & building from source",
  "Widgets, HUDs & settings",
  "Privacy, permissions & network",
  "License & contributing",
  "Other",
] as const;

export interface BugDraft {
  name: string;
  subject: string;
  area: string;
  windowsVersion: string;
  severity: string;
  message: string;
  expected: string;
}

export interface FeatureDraft {
  name: string;
  subject: string;
  targetArea: string;
  message: string;
}

export interface IdeaDraft {
  name: string;
  subject: string;
  theme: string;
  message: string;
}

export interface QuestionDraft {
  name: string;
  subject: string;
  topic: string;
  message: string;
}

export interface FeedbackDraftMap {
  bug: BugDraft;
  feature: FeatureDraft;
  idea: IdeaDraft;
  question: QuestionDraft;
}

export function createInitialFeedbackDrafts(): FeedbackDraftMap {
  return {
    bug: {
      name: "",
      subject: "",
      area: BUG_AREAS[0],
      windowsVersion: WINDOWS_VERSIONS[0],
      severity: BUG_SEVERITIES[1],
      message: "",
      expected: "",
    },
    feature: {
      name: "",
      subject: "",
      targetArea: FEATURE_AREAS[1],
      message: "",
    },
    idea: {
      name: "",
      subject: "",
      theme: IDEA_THEMES[0],
      message: "",
    },
    question: {
      name: "",
      subject: "",
      topic: QUESTION_TOPICS[1],
      message: "",
    },
  };
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed
    .split(/\s+/)
    .filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}

// Technical identifiers, OS acronyms, and product terms that should never trip gibberish checks.
const TECH_ALLOWLIST = new Set([
  "winrt",
  "wasapi",
  "smtc",
  "sqlite",
  "wal",
  "dpi",
  "gpu",
  "cpu",
  "ram",
  "hud",
  "huds",
  "msi",
  "nsis",
  "msix",
  "hwnd",
  "dwm",
  "uia",
  "ipc",
  "api",
  "url",
  "urls",
  "cli",
  "rgb",
  "hex",
  "os",
  "ui",
  "ux",
  "pc",
  "x64",
  "arm64",
  "ddc",
  "ci",
  "wmi",
  "wifi",
  "usb",
  "hdr",
  "fps",
  "hz",
  "vsync",
  "lrclib",
  "appdata",
  "localappdata",
  "webview2",
  "tauri",
  "rust",
  "nextjs",
  "github",
  "youtube",
  "spotify",
  "discord",
  "gmeet",
  "zoom",
  "claude",
  "codex",
  "pr",
  "prs",
  "faq",
  "ctrl",
  "alt",
  "shift",
  "win",
  "esc",
  "tab",
  "fn",
  "cmd",
  "exe",
  "dll",
  "json",
  "css",
  "html",
  "svg",
  "png",
  "ico",
  "http",
  "https",
  "localhost",
  "npm",
  "pnpm",
  "npx",
  "tsx",
  "jsx",
  "ts",
  "js",
  "rs",
  "toml",
  "md",
  "naphisle",
  "naphier",
  "naphiertech",
  "oled",
  "lcd",
  "fhd",
  "qhd",
  "uhd",
  "rgb",
  "srgb",
  "com",
  "ole",
  "sta",
  "win32",
  "pwsh",
  "nvm",
  "sdk",
  "ide",
  "vscode",
  "obs",
  "vlc",
  "mpv",
  "yt",
  "ytm",
  "mic",
  "cam",
  "msg",
  "msgs",
  "notif",
  "notifs",
  "idk",
  "btw",
  "fyi",
  "tbh",
  "pls",
  "plz",
  "thx",
  "ty",
  "ok",
  "okay",
  "app",
  "apps",
  "dev",
  "sync",
  "async",
  "ctrl+c",
  "ctrl+v",
  "alt+tab",
  "24h2",
  "23h2",
  "22h2",
  "1809",
  "360hz",
  "500hz",
  "144hz",
  "240hz",
  "120hz",
  "60hz",
]);

const KEYBOARD_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"] as const;

const KEYBOARD_MASH_RUNS = [
  "qwer",
  "wert",
  "erty",
  "rtyu",
  "tyui",
  "yuio",
  "uiop",
  "asdf",
  "sdfg",
  "dfgh",
  "fghj",
  "ghjk",
  "hjkl",
  "zxcv",
  "xcvb",
  "cvbn",
  "vbnm",
  "rewq",
  "trew",
  "ytre",
  "uytr",
  "iuyt",
  "oiuy",
  "poiu",
  "fdsa",
  "gfds",
  "hgfd",
  "jhgf",
  "kjhg",
  "lkjh",
  "vcxz",
  "bvcx",
  "nbvc",
  "mnbv",
];

// Non-English / keyboard-mash key pairs (avoids common English pairs like er/re, op/po, rt/tr, as/sa).
const MASH_KEY_PAIRS = new Set([
  "sd",
  "ds",
  "df",
  "fd",
  "fg",
  "gf",
  "hj",
  "jh",
  "jk",
  "kj",
  "kl",
  "lk",
  "fj",
  "jf",
  "dk",
  "kd",
  "gj",
  "jg",
  "fk",
  "kf",
  "hg",
  "zx",
  "xz",
  "cv",
  "vc",
  "vb",
  "bv",
  "bn",
  "nb",
  "nm",
  "mn",
  "zv",
  "vz",
  "xb",
  "bx",
  "qw",
  "wq",
  "yu",
  "uy",
  "qp",
  "pq",
]);

function isTechnicalToken(raw: string): boolean {
  const trimmed = raw.replace(/^[("'[{<`]+|[)"'\]}>`,.!?;:]+$/g, "");
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();

  if (TECH_ALLOWLIST.has(lower)) return true;
  if (/^https?:\/\//i.test(trimmed) || /^www\./i.test(trimmed)) return true;
  if (/^%[a-z0-9_]+%/i.test(trimmed)) return true;
  if (/[\\/]/.test(trimmed) && trimmed.length >= 3) return true;
  if (/^#[0-9a-f]{3,8}$/i.test(trimmed)) return true;
  if (/^@[\w.-]{2,39}$/.test(trimmed)) return true;
  if (/^v?\d+(?:\.\d+)+(?:-[a-z0-9.]+)?$/i.test(trimmed)) return true;
  if (/^\d+(?:px|ms|hz|mb|gb|kb|%|fps)$/i.test(trimmed)) return true;
  if (/^(?:ctrl|alt|shift|win|cmd)(?:\+[a-z0-9]+)+$/i.test(trimmed)) return true;
  if (/^[a-z0-9]+_[a-z0-9_]+$/i.test(trimmed)) return true;
  if (
    /^[a-z0-9-]+\.(?:exe|dll|db|json|ts|tsx|rs|toml|md|css|html|png|ico|msi)$/i.test(
      trimmed,
    )
  ) {
    return true;
  }
  if (/^\d+(?:\.\d+){3}(?::\d+)?$/.test(trimmed)) return true;
  return false;
}

function stripToAsciiLetters(token: string): string {
  return token
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
}

function isNonLatinWord(token: string): boolean {
  return /[^\u0000-\u024F]/.test(token) && /\p{L}/u.test(token);
}

function isSingleWordGibberish(cleaned: string): boolean {
  if (!cleaned) return false;

  // Reject mixed random digits & letters like "a9s8d7f6g" (not a version/unit/tech token)
  if (
    cleaned.length >= 6 &&
    /[a-z]/i.test(cleaned) &&
    /\d/.test(cleaned) &&
    (cleaned.match(/[a-z]\d|\d[a-z]/gi)?.length ?? 0) >= 3
  ) {
    return true;
  }

  const letters = stripToAsciiLetters(cleaned);
  if (letters.length < 3) return false;

  // 1. Overly long unspaced alphabetic mash (e.g. asdfghjklqwertyuiopzxcvbnm)
  if (letters.length >= 26) return true;

  // 2. Repeated single character (e.g. aaaa, sssss, hmmmmmm)
  if (/(.)\1{3,}/.test(letters)) return true;

  // 3. Repeating short chunk oscillation (e.g. asdasdasd, ababab, qweqweqwe)
  if (letters.length >= 6 && /^(.{1,3})\1{2,}$/.test(letters)) return true;
  if (letters.length >= 8 && /(.{2,3})\1{2,}/.test(letters)) return true;

  // 4. Direct QWERTY keyboard-row sweep of 4+ sequential keys (asdf, qwer, hjkl, zxcv, etc.)
  for (const run of KEYBOARD_MASH_RUNS) {
    if (letters.includes(run)) return true;
  }

  // 5. Vowelless alphabetic token of length >= 5 (e.g. bcdfg, sdfgh, klmnp, xcvbn)
  const vowelMatches = letters.match(/[aeiouy]/g);
  const vowelCount = vowelMatches ? vowelMatches.length : 0;
  if (letters.length >= 5 && vowelCount === 0) return true;

  // 6. Extreme vowel skew on long tokens
  const vowelRatio = vowelCount / letters.length;
  if (letters.length >= 8 && (vowelRatio < 0.1 || vowelRatio > 0.82)) {
    return true;
  }

  // 7. Impossible consonant clusters after collapsing doubled letters and normal English digraphs/blends
  const simplified = letters
    .replace(/([bcdfghjklmnpqrstvwxz])\1+/g, "$1")
    .replace(
      /(?:tch|dge|str|scr|spr|spl|shr|thr|chr|ght|ch|sh|th|gh|ph|wh|ck|ng|qu)/g,
      "X",
    );
  if (/[bcdfghjklmnpqrstvwxz]{5,}/.test(simplified)) {
    return true;
  }

  // 8. Keyboard-mash pair density (catches "sadafgasd", "dgsfgsdfg", "afsdgfsd", "gfdasgfd", "zxvczxcv")
  if (letters.length >= 6) {
    let mashPairCount = 0;
    for (let i = 0; i < letters.length - 1; i += 1) {
      if (MASH_KEY_PAIRS.has(letters.slice(i, i + 2))) {
        mashPairCount += 1;
      }
    }
    if (mashPairCount >= 2) {
      return true;
    }
    if (mashPairCount >= 1) {
      for (const row of KEYBOARD_ROWS) {
        let rowHits = 0;
        for (const ch of letters) {
          if (row.includes(ch)) rowHits += 1;
        }
        if (rowHits / letters.length >= 0.85) {
          return true;
        }
      }
    }
  }

  // 9. Low character diversity in long words (e.g. "ababacaba", "sadasdas")
  if (letters.length >= 8) {
    const uniqueChars = new Set(letters).size;
    if (uniqueChars <= 3) return true;
  }

  return false;
}

export function isGibberishWord(rawToken: string): boolean {
  if (isTechnicalToken(rawToken)) return false;
  if (isNonLatinWord(rawToken)) return false;

  const cleaned = rawToken.replace(/^[("'[{<`]+|[)"'\]}>`,.!?;:]+$/g, "");
  if (!cleaned) return false;

  // Check hyphenated compound words ("click-through", "auto-hide") piece-by-piece
  if (cleaned.includes("-")) {
    const parts = cleaned.split("-").filter(Boolean);
    if (parts.length > 1) {
      return parts.some(
        (part) => !isTechnicalToken(part) && isSingleWordGibberish(part),
      );
    }
  }

  return isSingleWordGibberish(cleaned);
}

export interface TextValidationResult {
  valid: boolean;
  error: string | null;
  wordCount: number;
}

export function validateOptionalName(name: string): TextValidationResult {
  const trimmed = name.trim();
  const wordCount = countWords(trimmed);
  if (!trimmed) {
    return { valid: true, error: null, wordCount: 0 };
  }
  if (trimmed.length > MAX_NAME_CHARS) {
    return {
      valid: false,
      error: `Keep your name or handle under ${MAX_NAME_CHARS} characters.`,
      wordCount,
    };
  }
  if (!/[\p{L}]/u.test(trimmed)) {
    return {
      valid: false,
      error: "Please enter a real name or GitHub handle (or leave it blank).",
      wordCount,
    };
  }
  const tokens = trimmed.split(/\s+/);
  if (tokens.some((token) => isGibberishWord(token))) {
    return {
      valid: false,
      error: "That doesn't look like a valid name or handle — please check or leave it blank.",
      wordCount,
    };
  }
  return { valid: true, error: null, wordCount };
}

export function validateSubject(subject: string): TextValidationResult {
  const trimmed = subject.trim();
  const wordCount = countWords(trimmed);

  if (!trimmed) {
    return { valid: false, error: "Add a short summary.", wordCount: 0 };
  }
  if (trimmed.length < 8 || wordCount < MIN_SUBJECT_WORDS) {
    return {
      valid: false,
      error: `Use at least ${MIN_SUBJECT_WORDS} words (8+ characters) so we understand the topic.`,
      wordCount,
    };
  }
  if (trimmed.length > 120 || wordCount > MAX_SUBJECT_WORDS) {
    return {
      valid: false,
      error: `Keep the summary concise (up to ${MAX_SUBJECT_WORDS} words / 120 characters).`,
      wordCount,
    };
  }

  const gibberishError = checkTextQuality(trimmed, { strictSingleWord: true });
  if (gibberishError) {
    return { valid: false, error: gibberishError, wordCount };
  }

  return { valid: true, error: null, wordCount };
}

export function validateLongText(
  text: string,
  options: {
    minWords: number;
    maxWords: number;
    optional?: boolean;
    fieldLabel?: string;
  },
): TextValidationResult {
  const trimmed = text.trim();
  const wordCount = countWords(trimmed);
  const label = options.fieldLabel ?? "Details";

  if (!trimmed) {
    if (options.optional) {
      return { valid: true, error: null, wordCount: 0 };
    }
    return {
      valid: false,
      error: `${label} is required.`,
      wordCount: 0,
    };
  }

  if (wordCount > options.maxWords) {
    return {
      valid: false,
      error: `Please stay within ${options.maxWords} words (currently ${wordCount}).`,
      wordCount,
    };
  }

  if (!options.optional && wordCount < options.minWords) {
    return {
      valid: false,
      error: `Please write at least ${options.minWords} words so we have enough detail to help.`,
      wordCount,
    };
  }

  const gibberishError = checkTextQuality(trimmed, { strictSingleWord: false });
  if (gibberishError) {
    return { valid: false, error: gibberishError, wordCount };
  }

  return { valid: true, error: null, wordCount };
}

function checkTextQuality(
  trimmed: string,
  options: { strictSingleWord: boolean },
): string | null {
  // Excessive repeated punctuation/symbols (e.g. "!!!!!!!!", "????????")
  if (/([^a-zA-Z0-9\s])\1{4,}/.test(trimmed)) {
    return "Please remove repeated symbol spam and describe your message clearly.";
  }

  // Must be mostly readable letters, not pure digits/punctuation
  const nonSpace = trimmed.replace(/\s+/g, "");
  const letterCount = (nonSpace.match(/\p{L}/gu) ?? []).length;
  if (nonSpace.length >= 6 && letterCount / nonSpace.length < 0.45) {
    return "Please write in plain sentences instead of numbers or random symbols.";
  }

  const rawTokens = trimmed
    .split(/\s+/)
    .filter((token) => /[\p{L}\p{N}]/u.test(token));

  if (rawTokens.length === 0) {
    return "Please enter a readable message.";
  }

  // Detect gibberish words
  const suspiciousTokens = rawTokens.filter((token) => isGibberishWord(token));
  if (options.strictSingleWord && suspiciousTokens.length >= 1) {
    return "Please use clear, real words — random letters or keyboard mashing aren't accepted.";
  }
  if (
    suspiciousTokens.length >= 2 ||
    (rawTokens.length <= 6 && suspiciousTokens.length >= 1) ||
    suspiciousTokens.length / rawTokens.length >= 0.25
  ) {
    return "Your message looks like random characters or keyboard mashing — please write a clear description.";
  }

  // Detect repeated-word spam ("test test test test", "hello world hello world ...")
  const normalizedWords = rawTokens
    .map((t) => t.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ""))
    .filter(Boolean);

  if (normalizedWords.length >= 4) {
    // 4+ identical words consecutively
    let runLen = 1;
    for (let i = 1; i < normalizedWords.length; i += 1) {
      if (normalizedWords[i] === normalizedWords[i - 1]) {
        runLen += 1;
        if (runLen >= 4) {
          return "Please write a real description instead of repeating the same word.";
        }
      } else {
        runLen = 1;
      }
    }
  }

  if (normalizedWords.length >= 6) {
    const counts = new Map<string, number>();
    for (const w of normalizedWords) {
      counts.set(w, (counts.get(w) ?? 0) + 1);
    }
    const uniqueCount = counts.size;
    if (uniqueCount === 1) {
      return "Please write a real description instead of repeating the same word.";
    }
    const maxFreq = Math.max(...counts.values());
    if (maxFreq / normalizedWords.length >= 0.45) {
      return "Your message repeats the same word too many times — please provide real details.";
    }
    const minUniqueRatio = normalizedWords.length >= 40 ? 0.18 : 0.28;
    if (uniqueCount / normalizedWords.length < minUniqueRatio) {
      return "Your message repeats the same few words too many times — please provide real details.";
    }
  }

  return null;
}

export interface FeedbackValidationErrors {
  name?: string;
  subject?: string;
  message?: string;
  expected?: string;
}

export function getCategoryMeta(id: FeedbackCategoryId): FeedbackCategoryMeta {
  return (
    FEEDBACK_CATEGORIES.find((cat) => cat.id === id) ?? {
      id: "bug",
      label: "Bug report",
      submitLabel: "Open bug report",
      githubLabel: "bug",
      titlePrefix: "[Bug]",
      minMessageWords: 8,
      maxMessageWords: MAX_FEEDBACK_WORDS,
      subjectPlaceholder: "e.g. Notch overlaps maximized Chrome on 125% DPI",
      messageLabel: "What happened & steps to reproduce",
      messagePlaceholder:
        "Describe what you did, what happened, and whether it happens every time...",
    }
  );
}

export function validateFeedbackDraft(
  category: FeedbackCategoryId,
  drafts: FeedbackDraftMap,
): FeedbackValidationErrors {
  const meta = getCategoryMeta(category);
  const errors: FeedbackValidationErrors = {};

  if (category === "bug") {
    const d = drafts.bug;
    const nameRes = validateOptionalName(d.name);
    if (!nameRes.valid && nameRes.error) errors.name = nameRes.error;

    const subjectRes = validateSubject(d.subject);
    if (!subjectRes.valid && subjectRes.error) errors.subject = subjectRes.error;

    const msgRes = validateLongText(d.message, {
      minWords: meta.minMessageWords,
      maxWords: meta.maxMessageWords,
      fieldLabel: "Steps & details",
    });
    if (!msgRes.valid && msgRes.error) errors.message = msgRes.error;

    const expectedRes = validateLongText(d.expected, {
      minWords: 3,
      maxWords: MAX_EXPECTED_WORDS,
      optional: true,
      fieldLabel: "Expected behavior",
    });
    if (!expectedRes.valid && expectedRes.error) {
      errors.expected = expectedRes.error;
    }
    return errors;
  }

  const d = drafts[category];
  const nameRes = validateOptionalName(d.name);
  if (!nameRes.valid && nameRes.error) errors.name = nameRes.error;

  const subjectRes = validateSubject(d.subject);
  if (!subjectRes.valid && subjectRes.error) errors.subject = subjectRes.error;

  const msgRes = validateLongText(d.message, {
    minWords: meta.minMessageWords,
    maxWords: meta.maxMessageWords,
    fieldLabel: meta.messageLabel,
  });
  if (!msgRes.valid && msgRes.error) errors.message = msgRes.error;

  return errors;
}

export interface FormattedFeedbackPayload {
  title: string;
  label: string;
  markdown: string;
  githubIssueUrl: string;
}

export function buildFeedbackPayload(
  category: FeedbackCategoryId,
  drafts: FeedbackDraftMap,
  issuesNewUrl: string = DEFAULT_GITHUB_ISSUES_NEW_URL,
): FormattedFeedbackPayload {
  const meta = getCategoryMeta(category);
  const common = drafts[category];
  const cleanSubject = common.subject.trim();
  const cleanName = common.name.trim();
  const title = `${meta.titlePrefix} ${cleanSubject}`;

  const lines: string[] = [];

  if (category === "bug") {
    const d = drafts.bug;
    lines.push("### Bug Report");
    lines.push("");
    lines.push(`- **Affected area:** ${d.area}`);
    lines.push(`- **Windows version:** ${d.windowsVersion}`);
    lines.push(`- **Severity:** ${d.severity}`);
    if (cleanName) lines.push(`- **Reported by:** ${cleanName}`);
    lines.push("");
    lines.push("### What happened & steps to reproduce");
    lines.push(d.message.trim());
    if (d.expected.trim()) {
      lines.push("");
      lines.push("### Expected behavior");
      lines.push(d.expected.trim());
    }
  } else if (category === "feature") {
    const d = drafts.feature;
    lines.push("### Feature Request");
    lines.push("");
    lines.push(`- **Target area:** ${d.targetArea}`);
    if (cleanName) lines.push(`- **Suggested by:** ${cleanName}`);
    lines.push("");
    lines.push("### Problem & desired behavior");
    lines.push(d.message.trim());
  } else if (category === "idea") {
    const d = drafts.idea;
    lines.push("### Idea");
    lines.push("");
    lines.push(`- **Theme:** ${d.theme}`);
    if (cleanName) lines.push(`- **Shared by:** ${cleanName}`);
    lines.push("");
    lines.push("### Concept");
    lines.push(d.message.trim());
  } else {
    const d = drafts.question;
    lines.push("### General Question");
    lines.push("");
    lines.push(`- **Topic:** ${d.topic}`);
    if (cleanName) lines.push(`- **Asked by:** ${cleanName}`);
    lines.push("");
    lines.push("### Question");
    lines.push(d.message.trim());
  }

  lines.push("");
  lines.push("---");
  lines.push("_Prepared via the NaphIsle website support form._");

  const markdown = lines.join("\n");
  const params = new URLSearchParams({
    title,
    labels: meta.githubLabel,
    body: markdown,
  });

  return {
    title,
    label: meta.githubLabel,
    markdown,
    githubIssueUrl: `${issuesNewUrl}?${params.toString()}`,
  };
}
