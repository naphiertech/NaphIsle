import { NextResponse, type NextRequest } from "next/server";
import {
  buildFeedbackPayload,
  validateFeedbackDraft,
  type FeedbackCategoryId,
  type FeedbackDraftMap,
} from "@/lib/feedback-validation";
import { createSlidingWindowRateLimiter } from "@/lib/feedback-rate-limit";
import { verifyTurnstileToken } from "@/lib/turnstile";
import {
  GITHUB_ISSUES_NEW_URL,
  GITHUB_OWNER,
  GITHUB_REPO,
  SITE_URL,
} from "@/lib/site";

export const runtime = "nodejs";

const VALID_CATEGORIES = new Set<FeedbackCategoryId>([
  "bug",
  "feature",
  "idea",
  "question",
]);

const rateLimiter = createSlidingWindowRateLimiter({
  maxRequests: 3,
  windowMs: 15 * 60_000,
});

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return (
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("cf-connecting-ip")?.trim() ||
    "unknown"
  );
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(obj: Record<string, unknown>, key: string, maxLen = 6_000): string {
  const raw = obj[key];
  return typeof raw === "string" ? raw.slice(0, maxLen) : "";
}

function sanitizeDrafts(raw: unknown): FeedbackDraftMap | null {
  if (!isObjectRecord(raw)) return null;
  const bug = isObjectRecord(raw.bug) ? raw.bug : {};
  const feature = isObjectRecord(raw.feature) ? raw.feature : {};
  const idea = isObjectRecord(raw.idea) ? raw.idea : {};
  const question = isObjectRecord(raw.question) ? raw.question : {};

  return {
    bug: {
      name: readString(bug, "name", 120),
      subject: readString(bug, "subject", 240),
      message: readString(bug, "message", 6_000),
      area: readString(bug, "area", 120),
      windowsVersion: readString(bug, "windowsVersion", 120),
      severity: readString(bug, "severity", 120),
      expected: readString(bug, "expected", 1_500),
    },
    feature: {
      name: readString(feature, "name", 120),
      subject: readString(feature, "subject", 240),
      message: readString(feature, "message", 6_000),
      targetArea: readString(feature, "targetArea", 120),
    },
    idea: {
      name: readString(idea, "name", 120),
      subject: readString(idea, "subject", 240),
      message: readString(idea, "message", 6_000),
      theme: readString(idea, "theme", 120),
    },
    question: {
      name: readString(question, "name", 120),
      subject: readString(question, "subject", 240),
      message: readString(question, "message", 6_000),
      topic: readString(question, "topic", 120),
    },
  };
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 },
    );
  }

  if (!isObjectRecord(body)) {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 },
    );
  }

  // Silent honeypot sink: bots filling hidden "website" field get a polite 200 without touching GitHub
  const honeypot = readString(body, "website", 200).trim();
  if (honeypot.length > 0) {
    return NextResponse.json({ mode: "accepted" }, { status: 200 });
  }

  const rawCategory = readString(body, "category", 32) as FeedbackCategoryId;
  if (!VALID_CATEGORIES.has(rawCategory)) {
    return NextResponse.json(
      { error: "Unsupported feedback category." },
      { status: 400 },
    );
  }

  const drafts = sanitizeDrafts(body.drafts);
  if (!drafts) {
    return NextResponse.json(
      { error: "Missing feedback fields." },
      { status: 400 },
    );
  }

  // Re-run full word-limit and anti-gibberish validation on the server
  const errors = validateFeedbackDraft(rawCategory, drafts);
  if (Object.keys(errors).length > 0) {
    return NextResponse.json(
      {
        error: "Please fix the highlighted fields before submitting.",
        errors,
      },
      { status: 400 },
    );
  }

  const payload = buildFeedbackPayload(
    rawCategory,
    drafts,
    GITHUB_ISSUES_NEW_URL,
  );

  // Verify Cloudflare Turnstile token when TURNSTILE_SECRET_KEY is configured
  const ip = getClientIp(req);
  const turnstileToken = readString(body, "turnstileToken", 2048);
  const expectedHostnames: string[] = [];
  try {
    expectedHostnames.push(new URL(SITE_URL).hostname);
  } catch {
    // Ignore malformed SITE_URL
  }
  const reqHost = req.headers.get("host")?.split(":")[0]?.trim();
  if (reqHost) expectedHostnames.push(reqHost);

  const turnstileResult = await verifyTurnstileToken({
    secretKey: process.env.TURNSTILE_SECRET_KEY,
    token: turnstileToken,
    remoteIp: ip,
    expectedHostnames:
      process.env.NODE_ENV === "production" ? expectedHostnames : undefined,
  });

  if (!turnstileResult.ok) {
    return NextResponse.json(
      {
        error: turnstileResult.message,
        fallbackIssueUrl: payload.githubIssueUrl,
        turnstileReset: true,
      },
      { status: 400 },
    );
  }

  // Rate limit per client IP (max 3 submissions per 15 minutes)
  const limit = rateLimiter.check(ip);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error:
          "Too many feedback submissions from this connection. Please wait a few minutes or open directly on GitHub.",
        fallbackIssueUrl: payload.githubIssueUrl,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(limit.retryAfterSeconds),
        },
      },
    );
  }

  const token = process.env.GITHUB_ISSUES_TOKEN?.trim();
  if (!token) {
    return NextResponse.json(
      {
        mode: "fallback",
        issueUrl: payload.githubIssueUrl,
        title: payload.title,
        markdown: payload.markdown,
        label: payload.label,
      },
      { status: 200 },
    );
  }

  const issueBody = `${payload.markdown}\n\n---\n_Submitted directly via bezell.vercel.app/support_`;

  try {
    const ghRes = await fetch(
      `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/issues`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "Content-Type": "application/json",
          "User-Agent": "Bezell-Web-Feedback/1.0",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        body: JSON.stringify({
          title: payload.title,
          body: issueBody,
          labels: [payload.label, "via-website"],
        }),
        signal: AbortSignal.timeout(10_000),
      },
    );

    if (!ghRes.ok) {
      // Graceful fallback so users never lose their carefully written report
      return NextResponse.json(
        {
          mode: "fallback",
          issueUrl: payload.githubIssueUrl,
          title: payload.title,
          markdown: payload.markdown,
          label: payload.label,
          notice:
            "Direct submission is temporarily unavailable — you can still post your pre-filled report directly on GitHub below.",
        },
        { status: 200 },
      );
    }

    const created = (await ghRes.json()) as {
      number?: number;
      html_url?: string;
    };
    const issueUrl =
      typeof created.html_url === "string" &&
      created.html_url.startsWith(
        `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/issues/`,
      )
        ? created.html_url
        : payload.githubIssueUrl;

    return NextResponse.json(
      {
        mode: "created",
        issueNumber: typeof created.number === "number" ? created.number : null,
        issueUrl,
        title: payload.title,
        markdown: payload.markdown,
        label: payload.label,
      },
      { status: 201 },
    );
  } catch {
    return NextResponse.json(
      {
        mode: "fallback",
        issueUrl: payload.githubIssueUrl,
        title: payload.title,
        markdown: payload.markdown,
        label: payload.label,
        notice:
          "Could not reach GitHub right now — use the button below to post directly on GitHub or copy your report.",
      },
      { status: 200 },
    );
  }
}
