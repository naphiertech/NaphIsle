export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface SlidingWindowRateLimiter {
  check(key: string, nowMs?: number): RateLimitDecision;
}

export function createSlidingWindowRateLimiter({
  maxRequests = 3,
  windowMs = 15 * 60_000,
  maxKeys = 2_000,
}: {
  maxRequests?: number;
  windowMs?: number;
  maxKeys?: number;
} = {}): SlidingWindowRateLimiter {
  const buckets = new Map<string, number[]>();

  function pruneStale(nowMs: number) {
    if (buckets.size < maxKeys) return;
    const cutoff = nowMs - windowMs;
    for (const [k, timestamps] of buckets) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        buckets.delete(k);
      } else {
        buckets.set(k, fresh);
      }
    }
  }

  return {
    check(key: string, nowMs: number = Date.now()): RateLimitDecision {
      const normalized = key.trim().toLowerCase() || "unknown";
      pruneStale(nowMs);

      const cutoff = nowMs - windowMs;
      const existing = (buckets.get(normalized) ?? []).filter((t) => t > cutoff);

      if (existing.length >= maxRequests) {
        const oldest = existing[0] ?? nowMs;
        const retryAfterMs = Math.max(1_000, oldest + windowMs - nowMs);
        buckets.set(normalized, existing);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1_000),
        };
      }

      existing.push(nowMs);
      buckets.set(normalized, existing);
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - existing.length),
        retryAfterSeconds: 0,
      };
    },
  };
}
