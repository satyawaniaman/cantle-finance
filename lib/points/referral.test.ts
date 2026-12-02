import { describe, expect, test } from "bun:test"

import {
  isReferralCode,
  issuedAtFresh,
  newReferralCode,
  referralMessage,
} from "@/lib/points/referral"

describe("referral codes", () => {
  test("8 characters from the alphabet", () => {
    for (let i = 0; i < 200; i++)
      expect(isReferralCode(newReferralCode())).toBe(true)
  })
  test("deterministic with a fixed random source", () => {
    const code = newReferralCode((b) => b.fill(0))
    expect(code).toBe("AAAAAAAA")
  })
  test("rejects lowercase, confusable characters and wrong lengths", () => {
    expect(isReferralCode("abcdefgh")).toBe(false)
    expect(isReferralCode("ABCDEFG0")).toBe(false)
    expect(isReferralCode("ABCDEFGHJ")).toBe(false)
  })
})

describe("binding message", () => {
  test("has the fixed format", () => {
    expect(referralMessage("W", "ABCDEFGH", "2026-11-01T00:00:00.000Z")).toBe(
      "Cantle referral\nWallet: W\nCode: ABCDEFGH\nIssued: 2026-11-01T00:00:00.000Z"
    )
  })
  test("is fresh for 10 minutes", () => {
    const now = Date.parse("2026-11-01T00:10:00.000Z")
    expect(issuedAtFresh("2026-11-01T00:00:00.000Z", now)).toBe(true)
    expect(issuedAtFresh("2026-10-31T23:59:59.000Z", now)).toBe(false)
    expect(issuedAtFresh("nope", now)).toBe(false)
  })
})
