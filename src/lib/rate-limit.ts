// Lightweight in-process rate limiter (fixed window).
//
// NOTE: state lives in memory, so on a multi-instance / serverless deployment
// (e.g. Vercel) each instance keeps its own counters — this is a best-effort
// throttle, not a global guarantee. For production-grade limiting back this
// with a shared store (Upstash Redis, Vercel KV, etc.). It still meaningfully
// slows brute-force / abuse and is correct for single-instance and dev.

interface Bucket {
  count: number;
  resetAt: number;
}

const store = new Map<string, Bucket>();
const MAX_KEYS = 10_000;

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
}

function prune(now: number) {
  if (store.size < MAX_KEYS) return;
  for (const [key, b] of store) {
    if (now >= b.resetAt) store.delete(key);
  }
}

/** Record one hit against `key`. Returns ok=false once the limit is exceeded. */
export function rateLimit(key: string, opts: RateLimitOptions): RateLimitResult {
  const now = Date.now();
  prune(now);

  const bucket = store.get(key);
  if (!bucket || now >= bucket.resetAt) {
    store.set(key, { count: 1, resetAt: now + opts.windowMs });
    return { ok: true, remaining: opts.limit - 1, retryAfterSeconds: 0 };
  }

  bucket.count += 1;
  const retryAfterSeconds = Math.ceil((bucket.resetAt - now) / 1000);
  if (bucket.count > opts.limit) {
    return { ok: false, remaining: 0, retryAfterSeconds };
  }
  return { ok: true, remaining: opts.limit - bucket.count, retryAfterSeconds };
}

/** Clear a key's counter (e.g. after a successful login). */
export function clearRateLimit(key: string): void {
  store.delete(key);
}

/** Best-effort client IP from proxy headers. Falls back to a constant. */
export function clientIp(headers: { get(name: string): string | null }): string {
  const fwd = headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return headers.get("x-real-ip")?.trim() || "unknown";
}
