import { describe, expect, it } from "bun:test"

import { oraclePriceToScaled } from "@/lib/kamino/price"

describe("oraclePriceToScaled", () => {
  it("scales a whole dollar to 1e15", () => {
    expect(oraclePriceToScaled("1")).toBe(10n ** 15n)
  })

  it("is exact for a live-looking oracle price", () => {
    expect(oraclePriceToScaled("98.864230780241")).toBe(98_864_230_780_241_000n)
  })

  it("floors past the 15th fractional digit", () => {
    expect(oraclePriceToScaled("1.0000000000000019")).toBe(
      1_000_000_000_000_001n
    )
    expect(oraclePriceToScaled("0.9999999999999999999")).toBe(
      999_999_999_999_999n
    )
  })

  it("reads Decimal's exponent form", () => {
    expect(oraclePriceToScaled("1e-7")).toBe(100_000_000n)
  })

  it("keeps a zero price as zero", () => {
    expect(oraclePriceToScaled("0")).toBe(0n)
  })

  it("refuses negative and non-finite prices", () => {
    expect(() => oraclePriceToScaled("-1")).toThrow(RangeError)
    expect(() => oraclePriceToScaled("NaN")).toThrow(RangeError)
    expect(() => oraclePriceToScaled("Infinity")).toThrow(RangeError)
  })

  it("throws on a malformed string", () => {
    expect(() => oraclePriceToScaled("abc")).toThrow()
  })
})
