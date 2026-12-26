import crypto from "node:crypto";

export const TURNSTILE_VERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export interface TurnstileVerifyParams {
  secretKey: string | undefined;
  token: string;
  remoteIp?: string;
  expectedHostnames?: string[];
  fetchImpl?: typeof fetch;
}

export type TurnstileVerifyResult =
  | { ok: true; skipped: boolean; hostname?: string }
  | {
      ok: false;
      reason:
        | "missing-token"
        | "rejected"
        | "hostname-mismatch"
        | "network-error";
      message: string;
      errorCodes?: string[];
    };

export async function verifyTurnstileToken({
  secretKey,
  token,
  remoteIp,
  expectedHostnames,
  fetchImpl = fetch,
}: TurnstileVerifyParams): Promise<TurnstileVerifyResult> {
  const trimmedSecret = secretKey?.trim() ?? "";
  if (!trimmedSecret) {
    return { ok: true, skipped: true };
  }

  const trimmedToken = token.trim();
  if (!trimmedToken || trimmedToken.length > 2048) {
    return {
      ok: false,
      reason: "missing-token",
      message: "Please complete the human verification check before submitting.",
    };
  }

  const body = new URLSearchParams();
  body.set("secret", trimmedSecret);
  body.set("response", trimmedToken);
  body.set("idempotency_key", crypto.randomUUID());
  if (remoteIp && remoteIp !== "unknown") {
    body.set("remoteip", remoteIp);
  }

  try {
    const res = await fetchImpl(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
      signal: AbortSignal.timeout(8_000),
    });

    if (!res.ok) {
      return {
        ok: false,
        reason: "network-error",
        message:
          "Could not verify the Cloudflare check right now. Please try again or post directly on GitHub.",
      };
    }

    const data = (await res.json()) as {
      success?: boolean;
      hostname?: string;
      "error-codes"?: unknown;
    };

    if (data.success !== true) {
      const errorCodes = Array.isArray(data["error-codes"])
        ? data["error-codes"].filter((c): c is string => typeof c === "string")
        : [];
      return {
        ok: false,
        reason: "rejected",
        errorCodes,
        message:
          "Human verification expired or failed. Please complete the check again.",
      };
    }

    const responseHost =
      typeof data.hostname === "string" ? data.hostname.toLowerCase() : "";
    const allowedHosts = (expectedHostnames ?? [])
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean);

    if (
      allowedHosts.length > 0 &&
      responseHost &&
      !allowedHosts.includes(responseHost)
    ) {
      return {
        ok: false,
        reason: "hostname-mismatch",
        message: "Verification check did not match this site. Please retry.",
      };
    }

    return { ok: true, skipped: false, hostname: responseHost || undefined };
  } catch {
    return {
      ok: false,
      reason: "network-error",
      message:
        "Could not reach Cloudflare verification right now. Please try again or post directly on GitHub.",
    };
  }
}
