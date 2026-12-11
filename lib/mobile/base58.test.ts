import { describe, expect, it } from "bun:test"
import bs58 from "bs58"

import { isBase58Address, isBase58Signature } from "@/lib/mobile/base58"

const ADDRESS = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
const SIGNATURE = bs58.encode(new Uint8Array(64).fill(1))

describe("isBase58Address", () => {
  it("accepts only base58 text that decodes to 32 bytes", () => {
    expect(isBase58Address(ADDRESS)).toBe(true)
    expect(isBase58Address("1111111111111111111111111111111")).toBe(false)
    expect(isBase58Address("0OIl0OIl0OIl0OIl0OIl0OIl0OIl0OIl")).toBe(false)
    expect(isBase58Address(null)).toBe(false)
  })
})

describe("isBase58Signature", () => {
  it("accepts only base58 text that decodes to 64 bytes", () => {
    expect(isBase58Signature(SIGNATURE)).toBe(true)
    expect(isBase58Signature("1".repeat(88))).toBe(false)
    expect(isBase58Signature("bad")).toBe(false)
    expect(isBase58Signature(null)).toBe(false)
  })
})
