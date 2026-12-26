import assert from "node:assert/strict";
import test from "node:test";
import { verifyTurnstileToken } from "./turnstile.ts";

test("skips verification when secret key is not configured", async () => {
  const result = await verifyTurnstileToken({
    secretKey: "",
    token: "",
  });
  assert.deepEqual(result, { ok: true, skipped: true });
});

test("rejects missing or oversized token when secret key is configured", async () => {
  const missing = await verifyTurnstileToken({
    secretKey: "test-secret",
    token: "   ",
  });
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.equal(missing.reason, "missing-token");

  const oversized = await verifyTurnstileToken({
    secretKey: "test-secret",
    token: "a".repeat(2049),
  });
  assert.equal(oversized.ok, false);
  if (!oversized.ok) assert.equal(oversized.reason, "missing-token");
});

test("accepts valid Cloudflare siteverify response and forwards remoteip", async () => {
  let capturedBody = "";
  const mockFetch = async (_url, init) => {
    capturedBody = String(init?.body ?? "");
    return new Response(
      JSON.stringify({ success: true, hostname: "bezell.vercel.app" }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  const result = await verifyTurnstileToken({
    secretKey: "secret-123",
    token: "token-abc",
    remoteIp: "203.0.113.42",
    expectedHostnames: ["bezell.vercel.app"],
    fetchImpl: mockFetch,
  });

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.skipped, false);
    assert.equal(result.hostname, "bezell.vercel.app");
  }
  const params = new URLSearchParams(capturedBody);
  assert.equal(params.get("secret"), "secret-123");
  assert.equal(params.get("response"), "token-abc");
  assert.equal(params.get("remoteip"), "203.0.113.42");
  assert.ok(params.get("idempotency_key"));
});

test("rejects failed Cloudflare verification with error codes", async () => {
  const mockFetch = async () =>
    new Response(
      JSON.stringify({
        success: false,
        "error-codes": ["timeout-or-duplicate"],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );

  const result = await verifyTurnstileToken({
    secretKey: "secret-123",
    token: "expired-token",
    fetchImpl: mockFetch,
  });

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "rejected");
    assert.deepEqual(result.errorCodes, ["timeout-or-duplicate"]);
  }
});

test("rejects hostname mismatch when expectedHostnames is enforced", async () => {
  const mockFetch = async () =>
    new Response(
      JSON.stringify({ success: true, hostname: "evil.example.com" }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );

  const result = await verifyTurnstileToken({
    secretKey: "secret-123",
    token: "token-abc",
    expectedHostnames: ["bezell.vercel.app"],
    fetchImpl: mockFetch,
  });

  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.reason, "hostname-mismatch");
});

test("fails closed on network error or non-200 response", async () => {
  const errResult = await verifyTurnstileToken({
    secretKey: "secret-123",
    token: "token-abc",
    fetchImpl: async () => {
      throw new Error("network down");
    },
  });
  assert.equal(errResult.ok, false);
  if (!errResult.ok) assert.equal(errResult.reason, "network-error");

  const httpErr = await verifyTurnstileToken({
    secretKey: "secret-123",
    token: "token-abc",
    fetchImpl: async () => new Response("bad gateway", { status: 502 }),
  });
  assert.equal(httpErr.ok, false);
  if (!httpErr.ok) assert.equal(httpErr.reason, "network-error");
});
