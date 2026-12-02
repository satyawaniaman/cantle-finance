import { afterAll, describe, expect, it, spyOn } from "bun:test"

import { isBase58Address, parseFeeBps, softBase58 } from "@/lib/fees/env-parse"

const warn = spyOn(console, "warn").mockImplementation(() => {})
afterAll(() => warn.mockRestore())

// A real public address (the USDC mint), so it decodes to 32 bytes.
const VALID = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"

describe("parseFeeBps", () => {
  it("returns the fallback when unset or empty", () => {
    expect(parseFeeBps(undefined, 10, "CANTLE_BORROW_FEE_BPS")).toBe(10)
    expect(parseFeeBps("", 20, "CANTLE_SWAP_FEE_BPS")).toBe(20)
  })

  it("accepts an integer from 0 to 100", () => {
    expect(parseFeeBps("15", 10, "A_FEE")).toBe(15)
    expect(parseFeeBps("0", 10, "A_FEE")).toBe(0)
    expect(parseFeeBps("100", 10, "A_FEE")).toBe(100)
  })

  it("disables the fee for a non-number", () => {
    expect(parseFeeBps("abc", 10, "B_FEE")).toBe(0)
  })

  it("disables the fee above 100", () => {
    expect(parseFeeBps("500", 10, "C_FEE")).toBe(0)
    expect(parseFeeBps("101", 10, "C_FEE")).toBe(0)
  })

  it("disables the fee for a decimal or a sign", () => {
    expect(parseFeeBps("1.5", 10, "D_FEE")).toBe(0)
    expect(parseFeeBps("-1", 10, "D_FEE")).toBe(0)
    expect(parseFeeBps(" 15", 10, "D_FEE")).toBe(0)
  })

  it("warns once per variable, naming it and never the value", () => {
    warn.mockClear()
    parseFeeBps("garbage-value-xyz", 10, "E_FEE")
    parseFeeBps("garbage-value-xyz", 10, "E_FEE")
    expect(warn).toHaveBeenCalledTimes(1)
    const line = warn.mock.calls[0].join(" ")
    expect(line).toContain("E_FEE")
    expect(line).not.toContain("garbage-value-xyz")
  })
})

describe("softBase58", () => {
  it("returns a valid address unchanged", () => {
    expect(softBase58(VALID, "CANTLE_TREASURY")).toBe(VALID)
  })

  it("returns undefined for unset or empty, without a warning", () => {
    warn.mockClear()
    expect(softBase58(undefined, "F_ADDR")).toBeUndefined()
    expect(softBase58("", "F_ADDR")).toBeUndefined()
    expect(warn).not.toHaveBeenCalled()
  })

  it("returns undefined and warns for an invalid value", () => {
    warn.mockClear()
    expect(softBase58("not-an-address", "G_ADDR")).toBeUndefined()
    // Base58 alphabet but the wrong decoded length.
    expect(softBase58("1111111111111111111111111111111", "G_ADDR")).toBe(
      undefined
    )
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0].join(" ")).toContain("G_ADDR")
  })
})

describe("isBase58Address", () => {
  it("accepts 32-byte keys and rejects others", () => {
    expect(isBase58Address(VALID)).toBe(true)
    expect(isBase58Address("11111111111111111111111111111111")).toBe(true)
    expect(isBase58Address("0OIl0OIl0OIl0OIl0OIl0OIl0OIl0OIl")).toBe(false)
    expect(isBase58Address("abc")).toBe(false)
  })
})
