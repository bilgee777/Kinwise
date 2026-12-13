/**
 * Fixed-window rate limiter keyed by client. In memory, so it is per server
 * instance: good enough to blunt a single noisy client; a shared store
 * (e.g. Redis) would be needed for a hard global limit.
 */
export function createRateLimiter({ limit, windowMs }: { limit: number; windowMs: number }) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return function consume(key: string, cost = 1, now: number = Date.now()): { ok: boolean; retryAfterSeconds: number } {
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
      // Opportunistic cleanup so the map can't grow forever.
      if (hits.size > 10_000) {
        for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      }
    }
    if (entry.count + cost > limit) {
      return { ok: false, retryAfterSeconds: Math.ceil((entry.resetAt - now) / 1000) };
    }
    entry.count += cost;
    return { ok: true, retryAfterSeconds: 0 };
  };
}

/** Best-effort client key. The IP is used only in memory for limiting, never stored. */
export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "unknown";
}
