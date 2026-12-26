import test from "node:test";
import assert from "node:assert/strict";
import { createSlidingWindowRateLimiter } from "./feedback-rate-limit.ts";

test("allows up to maxRequests within window and blocks excess with Retry-After", () => {
  const limiter = createSlidingWindowRateLimiter({
    maxRequests: 3,
    windowMs: 15 * 60_000,
  });

  const t0 = 1_000_000;
  assert.equal(limiter.check("203.0.113.10", t0).allowed, true);
  assert.equal(limiter.check("203.0.113.10", t0 + 10_000).allowed, true);
  assert.equal(limiter.check("203.0.113.10", t0 + 20_000).allowed, true);

  const blocked = limiter.check("203.0.113.10", t0 + 30_000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.equal(blocked.retryAfterSeconds, 870);

  // Different IP is unaffected
  assert.equal(limiter.check("203.0.113.11", t0 + 30_000).allowed, true);

  // After oldest entry expires, IP is allowed again
  assert.equal(limiter.check("203.0.113.10", t0 + 15 * 60_000 + 1).allowed, true);
});
