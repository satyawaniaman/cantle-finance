import { describe, expect, it } from "bun:test"

import {
  SHARE_SCALE,
  atomicToShares,
  effectiveMultiplier,
  formatShares,
  parseMultiplier,
  premiumBps,
  pricePerRealShare,
  rankBySharesOut,
} from "@/lib/stocks/shares"

describe("parseMultiplier", () => {
  it("parses 1 and 1.0017 at 1e18 scale", () => {
    expect(parseMultiplier("1")).toBe(SHARE_SCALE)
    expect(parseMultiplier("1.0017")).toBe(1_001_700_000_000_000_000n)
  })

  it("accepts finite numbers from chain/API reads", () => {
    expect(parseMultiplier(1.001701196801074)).toBe(1_001_701_196_801_074_000n)
  })

  it("truncates precision beyond 18 decimals rather than rounding up", () => {
    expect(parseMultiplier("1.0000000000000000009")).toBe(SHARE_SCALE)
  })

  it("rejects NaN, negative, invalid, and too-large multipliers", () => {
    expect(() => parseMultiplier(Number.NaN)).toThrow()
    expect(() => parseMultiplier("NaN")).toThrow()
    expect(() => parseMultiplier("-1")).toThrow()
    expect(() => parseMultiplier("nope")).toThrow()
    expect(() => parseMultiplier("1000000.000000000000000001")).toThrow()
    expect(() => parseMultiplier("1000000.0000000000000000001")).toThrow()
    expect(() => parseMultiplier(1_000_001)).toThrow()
    expect(parseMultiplier(1_000_000)).toBe(1_000_000n * SHARE_SCALE)
  })
})

describe("effectiveMultiplier", () => {
  const cfg = {
    multiplier: "1.000918",
    newMultiplier: "1.001701",
    newMultiplierEffectiveTimestamp: 1_800_000_000,
  }

  it("uses the current multiplier before the boundary", () => {
    expect(effectiveMultiplier(cfg, 1_799_999_999)).toBe(
      parseMultiplier("1.000918")
    )
  })

  it("uses the pending multiplier exactly at the boundary and after it", () => {
    expect(effectiveMultiplier(cfg, 1_800_000_000)).toBe(
      parseMultiplier("1.001701")
    )
    expect(effectiveMultiplier(cfg, 1_800_000_001)).toBe(
      parseMultiplier("1.001701")
    )
  })

  it("uses the current multiplier when there is no pending value", () => {
    expect(effectiveMultiplier({ multiplier: "1.0017" }, 1_800_000_000)).toBe(
      parseMultiplier("1.0017")
    )
  })
})

describe("atomicToShares", () => {
  it("converts decimals 6, 8, and 9 at multiplier 1", () => {
    expect(atomicToShares(1_000_000n, 6, SHARE_SCALE)).toBe(SHARE_SCALE)
    expect(atomicToShares(100_000_000n, 8, SHARE_SCALE)).toBe(SHARE_SCALE)
    expect(atomicToShares(1_000_000_000n, 9, SHARE_SCALE)).toBe(SHARE_SCALE)
  })

  it("applies a 1.0017 multiplier exactly", () => {
    const mult = parseMultiplier("1.0017")
    expect(atomicToShares(100_000_000n, 8, mult)).toBe(
      1_001_700_000_000_000_000n
    )
    expect(atomicToShares(1_000_000n, 6, mult)).toBe(1_001_700_000_000_000_000n)
  })

  it("floors share dust rather than overstating", () => {
    const mult = parseMultiplier("1.0017")
    // One atomic unit of an 8-decimal token is 0.010017e-6 real shares;
    // the exact scaled result ends in truncation, not a rounded-up digit.
    expect(atomicToShares(1n, 8, mult)).toBe(10_017_000_000n)
    expect(atomicToShares(1n, 9, mult)).toBe(1_001_700_000n)
  })
})

describe("formatShares", () => {
  it("formats whole, fractional, grouped, and tiny share amounts", () => {
    expect(formatShares(0n)).toBe("0")
    expect(formatShares(SHARE_SCALE)).toBe("1")
    expect(formatShares(63_800_000_000_000_000n)).toBe("0.0638")
    expect(formatShares(1_234n * SHARE_SCALE)).toBe("1,234")
  })

  it("truncates display precision rather than rounding up", () => {
    expect(formatShares(1_234_567_890_000_000_000n)).toBe("1.2345")
    expect(formatShares(1_999_999_999_999_999_999n)).toBe("1.9999")
  })
})

describe("rankBySharesOut", () => {
  it("ranks descending and keeps ties stable", () => {
    const first = { id: "first", sharesOut: 10n }
    const second = { id: "second", sharesOut: 20n }
    const third = { id: "third", sharesOut: 20n }
    const fourth = { id: "fourth", sharesOut: 5n }
    expect(rankBySharesOut([first, second, third, fourth])).toEqual([
      second,
      third,
      first,
      fourth,
    ])
  })
})

describe("pricePerRealShare and premiumBps", () => {
  it("divides token price by the multiplier", () => {
    const perShare = pricePerRealShare(100.17, parseMultiplier("1.0017"))
    expect(perShare).toBeCloseTo(100, 8)
  })

  it("computes positive and negative premium in bps", () => {
    expect(premiumBps(101, 100)).toBeCloseTo(100, 8)
    expect(premiumBps(99, 100)).toBeCloseTo(-100, 8)
  })

  it("returns null for missing or invalid inputs", () => {
    expect(pricePerRealShare(null, SHARE_SCALE)).toBeNull()
    expect(pricePerRealShare(100, 0n)).toBeNull()
    expect(premiumBps(null, 100)).toBeNull()
    expect(premiumBps(100, 0)).toBeNull()
  })
})
