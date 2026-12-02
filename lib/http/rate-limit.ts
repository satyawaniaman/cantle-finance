// Rate-limit helpers shared by the API routes (kept from the retired
// waitlist). Pure, no `server-only`.
//
// ONE CONVENTION: every count fed to `isOverCap` is a count of PRIOR events
// and never includes the request under evaluation. So with cap = 3, two
// prior events means the third is allowed and three means the fourth is
// refused.

/** Attempts per IP bucket per window. */
export const MAX_ATTEMPTS_PER_IP = 10
export const IP_WINDOW_MS = 60 * 60 * 1000

/** One shared bucket when no usable header is present. Never unlimited. */
export const SHARED_IP_BUCKET = "unknown"

/** The window's lower bound, or null in lifetime mode. */
export function windowStart(
  nowMs: number,
  windowMs: number | null
): Date | null {
  if (windowMs === null) return null
  return new Date(nowMs - windowMs)
}

/** `count` is always prior events, never including this request. */
export function isOverCap(count: number, cap: number): boolean {
  return count >= cap
}

function trimmed(value: string | null): string | null {
  if (value === null) return null
  const v = value.trim()
  return v === "" ? null : v
}

/**
 * The RIGHTMOST entry of an append-style list header. A caller can prepend to
 * x-forwarded-for but cannot stop the platform appending, so reading the right
 * is what makes the fallback non-spoofable. Reading the left is the bug
 * rate-limit.test.ts has a named test for.
 */
function rightmost(value: string | null): string | null {
  const v = trimmed(value)
  if (v === null) return null
  const parts = v.split(",")
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const entry = parts[i].trim()
    if (entry !== "") return entry
  }
  return null
}

/**
 * The IP bucket key, before hashing. Precedence:
 * `x-vercel-forwarded-for` (platform-set, overwrites any caller value) →
 * `x-real-ip` (platform-set) → `x-forwarded-for` RIGHTMOST → the shared
 * bucket.
 *
 * `request.ip` was removed in Next 15, so this has to come from a header, and
 * which header is a security decision. Trust in `x-vercel-forwarded-for`
 * comes from Vercel's platform documentation and is not verifiable from this
 * repository, so the IP axis is best-effort.
 */
export function clientIpKey(headers: Headers): string {
  return (
    trimmed(headers.get("x-vercel-forwarded-for")) ??
    trimmed(headers.get("x-real-ip")) ??
    rightmost(headers.get("x-forwarded-for")) ??
    SHARED_IP_BUCKET
  )
}

// ---------------------------------------------------------------------------
// Per-route fixed-window limiter (design §7.4). In-memory per instance, so
// the real ceiling is per serverless instance: best-effort, bounding the
// cheap abuse paths without new infrastructure.

export interface Limit {
  key: "ip" | "wallet"
  max: number
  windowMs: number
}

export type RouteLimitName =
  | "points_claim"
  | "points_settle"
  | "rewards_referral"
  | "build"
  | "swap_quote"
  | "rewards_read"
  | "read"

const MINUTE = 60_000
const HOUR = 60 * MINUTE

/**
 * - `points_claim`: POST /api/points/claim
 * - `points_settle`: POST /api/points/settle
 * - `rewards_referral`: POST /api/rewards/referral
 * - `build`: POST /api/lend/build, /api/swap/build, /api/staking/build
 * - `swap_quote`: GET /api/swap/quote
 * - `rewards_read`: GET /api/rewards, /api/rewards/leaderboard
 * - `read`: GET /api/markets, /pools, /positions, /balances, /staking,
 *   /status, /cantle/stats
 */
export const LIMITS: Record<RouteLimitName, readonly Limit[]> = {
  points_claim: [
    { key: "ip", max: 10, windowMs: MINUTE },
    { key: "wallet", max: 30, windowMs: HOUR },
  ],
  points_settle: [
    { key: "ip", max: 5, windowMs: MINUTE },
    { key: "wallet", max: 6, windowMs: HOUR },
  ],
  rewards_referral: [
    { key: "ip", max: 5, windowMs: MINUTE },
    { key: "wallet", max: 5, windowMs: HOUR },
  ],
  build: [{ key: "ip", max: 20, windowMs: MINUTE }],
  swap_quote: [{ key: "ip", max: 60, windowMs: MINUTE }],
  rewards_read: [{ key: "ip", max: 60, windowMs: MINUTE }],
  read: [{ key: "ip", max: 120, windowMs: MINUTE }],
}

/** Most buckets one instance keeps; the oldest inserted is evicted first. */
export const MAX_LIMITER_KEYS = 10_000

export type LimitResult =
  { ok: true } | { ok: false; retryAfterSeconds: number }

export interface Limiter {
  /**
   * Records the hit on every bucket whose axis has a key in `keys`, and
   * returns `ok: false` when any of them is now over its max. Pass only
   * `{ ip }` before the body parses and only `{ wallet }` after it, so each
   * axis counts a request once. `scope` separates buckets of routes that
   * share a limit row (defaults to the route name).
   */
  hit(
    route: RouteLimitName,
    keys: { ip?: string; wallet?: string },
    scope?: string
  ): LimitResult
  /** Bucket count, for tests. */
  size(): number
}

interface Bucket {
  windowStart: number
  count: number
}

export function createLimiter(now: () => number = Date.now): Limiter {
  const buckets = new Map<string, Bucket>()

  function bucketFor(id: string, windowStart: number): Bucket {
    const existing = buckets.get(id)
    if (existing && existing.windowStart === windowStart) return existing
    // A new or expired bucket is (re)inserted at the end, so eviction order
    // follows the last window start, not the first ever hit.
    if (existing) buckets.delete(id)
    while (buckets.size >= MAX_LIMITER_KEYS) {
      const oldest = buckets.keys().next().value
      if (oldest === undefined) break
      buckets.delete(oldest)
    }
    const fresh = { windowStart, count: 0 }
    buckets.set(id, fresh)
    return fresh
  }

  return {
    hit(route, keys, scope = route) {
      const t = now()
      let retryAfterSeconds = 0
      for (const limit of LIMITS[route]) {
        const key = keys[limit.key]
        if (key === undefined) continue
        const windowStart = Math.floor(t / limit.windowMs) * limit.windowMs
        const id = `${scope}|${limit.key}|${limit.windowMs}|${key}`
        const bucket = bucketFor(id, windowStart)
        bucket.count += 1
        if (bucket.count > limit.max) {
          const wait = Math.ceil((windowStart + limit.windowMs - t) / 1000)
          retryAfterSeconds = Math.max(retryAfterSeconds, wait, 1)
        }
      }
      return retryAfterSeconds > 0
        ? { ok: false, retryAfterSeconds }
        : { ok: true }
    },
    size() {
      return buckets.size
    },
  }
}
