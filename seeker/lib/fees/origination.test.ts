import { describe, expect, it } from "bun:test"

import {
  BPS_DENOMINATOR,
  netReceivedAtomic,
  originationFeeAtomic,
  originationFeeLine,
} from "@/lib/fees/origination"

const U64_MAX = 18_446_744_073_709_551_615n
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"

describe("originationFeeAtomic", () => {
  it("charges 10 bps on 1 USDC as 1,000 atomic", () => {
    expect(originationFeeAtomic(1_000_000n, 10)).toBe(1_000n)
  })

  it("rounds down, in the user's favour", () => {
    expect(originationFeeAtomic(1n, 10)).toBe(0n)
    expect(originationFeeAtomic(9_999n, 1)).toBe(0n)
    expect(originationFeeAtomic(10_000n, 1)).toBe(1n)
    expect(originationFeeAtomic(1_999n, 10)).toBe(1n)
  })

  it("is exact at u64 max and 100 bps (no overflow)", () => {
    expect(originationFeeAtomic(U64_MAX, 100)).toBe(
      (U64_MAX * 100n) / BPS_DENOMINATOR
    )
    expect(originationFeeAtomic(U64_MAX, 100)).toBe(184_467_440_737_095_516n)
  })

  it("is 0n for 0 bps or a non-positive borrow", () => {
    expect(originationFeeAtomic(1_000_000n, 0)).toBe(0n)
    expect(originationFeeAtomic(0n, 10)).toBe(0n)
    expect(originationFeeAtomic(-5n, 10)).toBe(0n)
  })

  it("throws RangeError for bps 101, -1, and 1.5", () => {
    expect(() => originationFeeAtomic(1n, 101)).toThrow(RangeError)
    expect(() => originationFeeAtomic(1n, -1)).toThrow(RangeError)
    expect(() => originationFeeAtomic(1n, 1.5)).toThrow(RangeError)
    expect(() => originationFeeAtomic(1n, Number.NaN)).toThrow(RangeError)
  })
})

describe("originationFeeLine", () => {
  it("describes the fee in the borrowed mint", () => {
    expect(
      originationFeeLine({
        borrowAtomic: 1_500_000_000n,
        bps: 10,
        mint: USDC,
        decimals: 6,
        symbol: "USDC",
      })
    ).toEqual({
      kind: "cantle_origination",
      label: "Cantle origination fee",
      amountAtomic: 1_500_000n,
      mint: USDC,
      decimals: 6,
      bps: 10,
    })
  })

  it("is null when the fee rounds to 0n or is disabled", () => {
    const base = { mint: USDC, decimals: 6, symbol: "USDC" }
    expect(originationFeeLine({ ...base, borrowAtomic: 1n, bps: 10 })).toBe(
      null
    )
    expect(
      originationFeeLine({ ...base, borrowAtomic: 1_000_000n, bps: 0 })
    ).toBeNull()
  })
})

describe("netReceivedAtomic", () => {
  it("is the borrow minus the fee", () => {
    expect(netReceivedAtomic(1_000_000n, 1_000n)).toBe(999_000n)
    expect(netReceivedAtomic(1n, 0n)).toBe(1n)
  })

  it("rejects a fee above the borrow or below zero", () => {
    expect(() => netReceivedAtomic(1n, 2n)).toThrow(RangeError)
    expect(() => netReceivedAtomic(1n, -1n)).toThrow(RangeError)
  })
})
