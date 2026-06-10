import "server-only";

/**
 * Tiny in-memory fixed-window rate limiter.
 *
 * Good enough for a single-instance deployment or basic abuse protection on a
 * route handler (e.g. the crypto checkout endpoint). It keeps counters in a
 * module-level Map keyed by `<bucket>:<identifier>` (identifier is usually the
 * client IP), so it resets on cold start and does NOT share state across
 * serverless instances. For production-grade, multi-instance limiting, back this
 * with Redis/Upstash instead — the call sites only depend on the shape below.
 */

export interface RateLimitOptions {
  /** Max requests allowed per window. */
  max: number;
  /** Window length in milliseconds. */
  windowMs: number;
}

export interface RateLimitResult {
  /** True if the request is allowed (under the limit). */
  ok: boolean;
  /** Requests remaining in the current window. */
  remaining: number;
  /** Epoch ms when the current window resets. */
  resetAt: number;
}

type Entry = { count: number; resetAt: number };

const buckets = new Map<string, Entry>();

/**
 * Record a hit for `identifier` within `bucket` and report whether it's allowed.
 *
 *   if (!rateLimit("checkout-crypto", ip, { max: 20, windowMs: 60_000 }).ok) {
 *     return NextResponse.json({ error: "too many requests" }, { status: 429 });
 *   }
 */
export function rateLimit(
  bucket: string,
  identifier: string,
  opts: RateLimitOptions,
): RateLimitResult {
  const key = `${bucket}:${identifier}`;
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    const resetAt = now + opts.windowMs;
    buckets.set(key, { count: 1, resetAt });
    return { ok: true, remaining: Math.max(0, opts.max - 1), resetAt };
  }

  existing.count += 1;
  const ok = existing.count <= opts.max;
  return {
    ok,
    remaining: Math.max(0, opts.max - existing.count),
    resetAt: existing.resetAt,
  };
}

/**
 * Best-effort client IP from common proxy headers (Vercel / standard reverse
 * proxies). Falls back to "unknown" so the limiter still buckets traffic when no
 * header is present. Never trust this for security decisions — it's spoofable;
 * it's only for coarse abuse throttling.
 */
export function getClientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    // First entry is the original client.
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return (
    request.headers.get("x-real-ip") ??
    request.headers.get("cf-connecting-ip") ??
    "unknown"
  );
}
