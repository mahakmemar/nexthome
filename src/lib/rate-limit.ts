// A small in-memory limiter: at most `limit` calls per `windowMs` for one key (usually an IP).
// Server-only. It resets when the server restarts and is per server process, which is enough to
// stop casual abuse of an endpoint; it is not a substitute for a firewall.

// Kept on globalThis so every route in the server shares one set of counts.
const g = globalThis as unknown as { __rateHits?: Map<string, number[]> };
const hits = (g.__rateHits ??= new Map<string, number[]>());

export function tooMany(key: string, limit: number, windowMs: number, now = Date.now()) {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    for (const [k, times] of hits) if (times.every((t) => now - t >= windowMs)) hits.delete(k);
  }
  return recent.length > limit;
}

/** The caller's address as far as the request tells us (behind a proxy, the first forwarded one). */
export function clientKey(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}

/** Forgets every count. Simulate mode calls this when it loads a scenario, so tests start fresh. */
export function resetRateLimits() {
  hits.clear();
}
