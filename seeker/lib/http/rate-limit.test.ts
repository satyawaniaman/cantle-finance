import { describe, expect, it } from "bun:test"

import {
  clientIpKey,
  createLimiter,
  IP_WINDOW_MS,
  isOverCap,
  LIMITS,
  MAX_ATTEMPTS_PER_IP,
  MAX_LIMITER_KEYS,
  SHARED_IP_BUCKET,
  windowStart,
} from "@/lib/http/rate-limit"

// EVERY count below is a count of PRIOR events: the counter is read before
// this request is recorded. So `9 → allowed` reads as "nine attempts already
// happened, the tenth is allowed".

const NOW = 1_700_000_000_000

describe("the IP axis boundary", () => {
  it("permits exactly ten attempts per window", () => {
    expect(MAX_ATTEMPTS_PER_IP).toBe(10)
    expect(isOverCap(8, MAX_ATTEMPTS_PER_IP)).toBe(false)
    // The tenth attempt.
    expect(isOverCap(9, MAX_ATTEMPTS_PER_IP)).toBe(false)
    // The eleventh.
    expect(isOverCap(10, MAX_ATTEMPTS_PER_IP)).toBe(true)
    expect(isOverCap(11, MAX_ATTEMPTS_PER_IP)).toBe(true)
  })
})

describe("windowStart", () => {
  it("is now minus the window for a numeric window", () => {
    expect(windowStart(NOW, 1000)?.getTime()).toBe(NOW - 1000)
  })

  it("is null in lifetime mode, so the query counts every send ever", () => {
    expect(windowStart(NOW, null)).toBeNull()
  })

  it("holds the one-hour IP window", () => {
    expect(IP_WINDOW_MS).toBe(60 * 60 * 1000)
  })

  it("places the bound so a send exactly at it falls outside the window", () => {
    // Mirrors the SQL predicate `created_at > $windowStart`: a row exactly at
    // the bound is already out of the window, one millisecond later is in.
    const inWindow = (createdAtMs: number, bound: Date | null) =>
      bound === null || createdAtMs > bound.getTime()

    const bound = windowStart(NOW, 1000)
    expect(inWindow(NOW - 1000, bound)).toBe(false)
    expect(inWindow(NOW - 999, bound)).toBe(true)
    expect(inWindow(NOW - 1001, bound)).toBe(false)
  })

  it("counts a send of any age in lifetime mode", () => {
    const inWindow = (createdAtMs: number, bound: Date | null) =>
      bound === null || createdAtMs > bound.getTime()

    expect(inWindow(0, windowStart(NOW, null))).toBe(true)
  })
})

function headers(init: Record<string, string>): Headers {
  return new Headers(init)
}

describe("clientIpKey precedence", () => {
  it("prefers x-vercel-forwarded-for over both others", () => {
    expect(
      clientIpKey(
        headers({
          "x-vercel-forwarded-for": "1.1.1.1",
          "x-real-ip": "2.2.2.2",
          "x-forwarded-for": "3.3.3.3",
        })
      )
    ).toBe("1.1.1.1")
  })

  it("falls back to x-real-ip", () => {
    expect(
      clientIpKey(
        headers({ "x-real-ip": "2.2.2.2", "x-forwarded-for": "3.3.3.3" })
      )
    ).toBe("2.2.2.2")
  })

  it("uses x-forwarded-for only when both are absent", () => {
    expect(clientIpKey(headers({ "x-forwarded-for": "3.3.3.3" }))).toBe(
      "3.3.3.3"
    )
  })

  it("trims whitespace", () => {
    expect(clientIpKey(headers({ "x-real-ip": "  2.2.2.2  " }))).toBe("2.2.2.2")
  })

  it("treats an empty header as absent", () => {
    expect(
      clientIpKey(
        headers({ "x-vercel-forwarded-for": "   ", "x-real-ip": "2.2.2.2" })
      )
    ).toBe("2.2.2.2")
  })

  it("falls back to the shared bucket with no usable header", () => {
    expect(clientIpKey(headers({}))).toBe(SHARED_IP_BUCKET)
    expect(SHARED_IP_BUCKET).toBe("unknown")
  })
})

describe("x-forwarded-for is read rightmost, not leftmost", () => {
  it("returns the platform-appended entry, not the caller-supplied one", () => {
    // A test asserting "1.2.3.4" here would be asserting the spoof bug: a
    // caller can prepend to this header, so the leftmost entry is attacker
    // controlled.
    expect(
      clientIpKey(headers({ "x-forwarded-for": "1.2.3.4, 9.9.9.9" }))
    ).toBe("9.9.9.9")
  })

  it("skips a trailing empty entry", () => {
    expect(
      clientIpKey(headers({ "x-forwarded-for": "1.2.3.4, 9.9.9.9, " }))
    ).toBe("9.9.9.9")
  })
})

// A clock the tests move by hand, starting on a minute boundary.
function clock(start = 1_700_000_040_000) {
  let t = start
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms
    },
  }
}

describe("LIMITS (design §7.4)", () => {
  it("matches the table", () => {
    expect(LIMITS.points_claim).toEqual([
      { key: "ip", max: 10, windowMs: 60_000 },
      { key: "wallet", max: 30, windowMs: 3_600_000 },
    ])
    expect(LIMITS.points_settle).toEqual([
      { key: "ip", max: 5, windowMs: 60_000 },
      { key: "wallet", max: 6, windowMs: 3_600_000 },
    ])
    expect(LIMITS.rewards_referral).toEqual([
      { key: "ip", max: 5, windowMs: 60_000 },
      { key: "wallet", max: 5, windowMs: 3_600_000 },
    ])
    expect(LIMITS.build).toEqual([{ key: "ip", max: 20, windowMs: 60_000 }])
    expect(LIMITS.swap_quote).toEqual([
      { key: "ip", max: 60, windowMs: 60_000 },
    ])
    expect(LIMITS.rewards_read).toEqual([
      { key: "ip", max: 60, windowMs: 60_000 },
    ])
    expect(LIMITS.read).toEqual([{ key: "ip", max: 120, windowMs: 60_000 }])
  })
})

describe("createLimiter", () => {
  it("allows exactly max hits per window, then refuses with retry-after", () => {
    const c = clock()
    const limiter = createLimiter(c.now)
    for (let i = 0; i < 20; i++) {
      expect(limiter.hit("build", { ip: "1.1.1.1" }).ok).toBe(true)
    }
    c.advance(15_000)
    const over = limiter.hit("build", { ip: "1.1.1.1" })
    expect(over).toEqual({ ok: false, retryAfterSeconds: 45 })
  })

  it("resets when the window rolls over", () => {
    const c = clock()
    const limiter = createLimiter(c.now)
    for (let i = 0; i < 5; i++) limiter.hit("points_settle", { ip: "a" })
    expect(limiter.hit("points_settle", { ip: "a" }).ok).toBe(false)
    c.advance(60_000)
    expect(limiter.hit("points_settle", { ip: "a" }).ok).toBe(true)
  })

  it("keeps IPs and routes apart", () => {
    const limiter = createLimiter(clock().now)
    for (let i = 0; i < 5; i++) limiter.hit("points_settle", { ip: "a" })
    expect(limiter.hit("points_settle", { ip: "a" }).ok).toBe(false)
    expect(limiter.hit("points_settle", { ip: "b" }).ok).toBe(true)
    expect(limiter.hit("read", { ip: "a" }).ok).toBe(true)
  })

  it("keeps scopes that share a limit row apart", () => {
    const limiter = createLimiter(clock().now)
    for (let i = 0; i < 120; i++) {
      limiter.hit("read", { ip: "a" }, "/api/markets")
    }
    expect(limiter.hit("read", { ip: "a" }, "/api/markets").ok).toBe(false)
    expect(limiter.hit("read", { ip: "a" }, "/api/positions").ok).toBe(true)
  })

  it("enforces the wallet axis across IPs, on its hourly window", () => {
    const c = clock()
    const limiter = createLimiter(c.now)
    // Six settles per hour per wallet, each from a different IP.
    for (let i = 0; i < 6; i++) {
      expect(limiter.hit("points_settle", { wallet: "W" }).ok).toBe(true)
    }
    const over = limiter.hit("points_settle", { wallet: "W" })
    expect(over.ok).toBe(false)
    if (!over.ok) expect(over.retryAfterSeconds).toBeGreaterThan(60)
    // A minute later the IP window has rolled, the wallet window has not.
    c.advance(60_000)
    expect(limiter.hit("points_settle", { wallet: "W" }).ok).toBe(false)
    expect(limiter.hit("points_settle", { ip: "fresh" }).ok).toBe(true)
    expect(limiter.hit("points_settle", { wallet: "other" }).ok).toBe(true)
  })

  it("counts each axis once when the IP and wallet are checked separately", () => {
    const limiter = createLimiter(clock().now)
    for (let i = 0; i < 5; i++) {
      expect(limiter.hit("rewards_referral", { ip: "a" }).ok).toBe(true)
      expect(limiter.hit("rewards_referral", { wallet: "W" }).ok).toBe(true)
    }
    expect(limiter.hit("rewards_referral", { ip: "a" }).ok).toBe(false)
    expect(limiter.hit("rewards_referral", { wallet: "W" }).ok).toBe(false)
  })

  it("refuses when either axis is over in a combined hit", () => {
    const limiter = createLimiter(clock().now)
    for (let i = 0; i < 5; i++) limiter.hit("rewards_referral", { wallet: "W" })
    expect(
      limiter.hit("rewards_referral", { ip: "new-ip", wallet: "W" }).ok
    ).toBe(false)
  })

  it("ignores the wallet key on a route with no wallet axis", () => {
    const limiter = createLimiter(clock().now)
    limiter.hit("build", { wallet: "W" })
    expect(limiter.size()).toBe(0)
  })

  it("caps the map at 10,000 keys, evicting the oldest first", () => {
    const limiter = createLimiter(clock().now)
    // Exhaust the first IP so eviction is observable.
    for (let i = 0; i < 6; i++) limiter.hit("points_settle", { ip: "first" })
    expect(limiter.hit("points_settle", { ip: "first" }).ok).toBe(false)
    for (let i = 0; i < MAX_LIMITER_KEYS; i++) {
      limiter.hit("points_settle", { ip: `ip-${i}` })
    }
    expect(limiter.size()).toBe(MAX_LIMITER_KEYS)
    // "first" was the oldest bucket and is gone, so it starts fresh.
    expect(limiter.hit("points_settle", { ip: "first" }).ok).toBe(true)
    expect(limiter.size()).toBe(MAX_LIMITER_KEYS)
  })
})
