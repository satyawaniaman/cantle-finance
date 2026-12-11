import { describe, expect, it } from "bun:test"

import { chainErrorToString, deriveMobileTxStatus } from "@/lib/mobile/status"

describe("deriveMobileTxStatus", () => {
  it("is confirmed when the signature status is confirmed", () => {
    expect(
      deriveMobileTxStatus({
        status: {
          slot: 123,
          err: null,
          confirmationStatus: "confirmed",
        },
        blockHeight: 200,
        lastValidBlockHeight: 180,
      })
    ).toEqual({ status: "confirmed", error: null })
  })

  it("is finalized when confirmations are null on an old-style status", () => {
    expect(
      deriveMobileTxStatus({
        status: { slot: 123, confirmations: null, err: null },
        blockHeight: 200,
        lastValidBlockHeight: 180,
      })
    ).toEqual({ status: "confirmed", error: null })
  })

  it("is failed whenever the chain status carries an error", () => {
    const result = deriveMobileTxStatus({
      status: {
        slot: 123,
        err: { InstructionError: [0, "Custom"] },
        confirmationStatus: "confirmed",
      },
      blockHeight: 200,
      lastValidBlockHeight: 180,
    })
    expect(result.status).toBe("failed")
    expect(result.error).toContain("InstructionError")
  })

  it("is pending while the blockhash window is still open", () => {
    expect(
      deriveMobileTxStatus({
        status: null,
        blockHeight: 180,
        lastValidBlockHeight: 180,
      })
    ).toEqual({ status: "pending", error: null })
  })

  it("is expired only after the block height passes the last valid height", () => {
    expect(
      deriveMobileTxStatus({
        status: null,
        blockHeight: 181,
        lastValidBlockHeight: 180,
      })
    ).toEqual({ status: "expired", error: null })
  })

  it("a processed transaction is pending inside the window and expired after it", () => {
    expect(
      deriveMobileTxStatus({
        status: {
          slot: 123,
          err: null,
          confirmationStatus: "processed",
        },
        blockHeight: 181,
        lastValidBlockHeight: 180,
      }).status
    ).toBe("expired")
    expect(
      deriveMobileTxStatus({
        status: {
          slot: 123,
          err: null,
          confirmationStatus: "processed",
        },
        blockHeight: 180,
        lastValidBlockHeight: 180,
      }).status
    ).toBe("pending")
  })
})

describe("chainErrorToString", () => {
  it("serializes structured chain errors and truncates them", () => {
    expect(chainErrorToString({ InstructionError: [1, "Custom"] })).toBe(
      '{"InstructionError":[1,"Custom"]}'
    )
    expect(chainErrorToString("x".repeat(400))).toHaveLength(300)
    expect(chainErrorToString(null)).toBeNull()
  })
})
