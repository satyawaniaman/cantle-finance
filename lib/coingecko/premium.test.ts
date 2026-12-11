import { describe, expect, it } from "bun:test"

import { premiumBps, representativePremiumBps } from "@/lib/coingecko/premium"

describe("premiumBps", () => {
  it("computes signed basis points against the reference price", () => {
    expect(premiumBps(101, 100)).toBeCloseTo(100)
    expect(premiumBps(99.5, 100)).toBeCloseTo(-50)
    expect(premiumBps(100, 100)).toBe(0)
  })

  it("returns null when either price is unavailable or invalid", () => {
    expect(premiumBps(null, 100)).toBeNull()
    expect(premiumBps(101, null)).toBeNull()
    expect(premiumBps(101, 0)).toBeNull()
    expect(premiumBps(101, -100)).toBeNull()
    expect(premiumBps(-1, 100)).toBeNull()
    expect(premiumBps(Number.NaN, 100)).toBeNull()
  })

  it("allows a zero token price as a real quote", () => {
    expect(premiumBps(0, 100)).toBe(-10_000)
  })
})

describe("representativePremiumBps", () => {
  it("uses the priced variant with the most liquidity", () => {
    expect(
      representativePremiumBps(
        [
          { price: 105, liquidityUsd: 10 },
          { price: 101, liquidityUsd: 1_000 },
          { price: 102, liquidityUsd: null },
        ],
        100
      )
    ).toBeCloseTo(100)
  })

  it("falls back to the first valid price when liquidity is missing", () => {
    expect(
      representativePremiumBps(
        [
          { price: null, liquidityUsd: null },
          { price: 102, liquidityUsd: null },
          { price: 104, liquidityUsd: null },
        ],
        100
      )
    ).toBeCloseTo(200)
  })

  it("returns null when no valid variant price exists", () => {
    expect(
      representativePremiumBps(
        [
          { price: null, liquidityUsd: 100 },
          { price: Number.NaN, liquidityUsd: 100 },
        ],
        100
      )
    ).toBeNull()
    expect(
      representativePremiumBps([{ price: 101, liquidityUsd: 1 }], 0)
    ).toBeNull()
  })
})
