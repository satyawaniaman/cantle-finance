import { describe, expect, it } from "bun:test"

import {
  feeAtomicForBps,
  rfqExpiryMs,
  rfqFeeLines,
  rfqOrderToQuote,
  rfqPriceImpactPct,
  rfqVenueFee,
  swapV2ExecuteSchema,
  swapV2OrderSchema,
} from "@/lib/swap/rfq"

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
const NVDAON = "gEGtLTPNQ7jcg25zTetkbmF7teoDLcrfTnQfmn2ondo"
const TAKER = "GkwFnmMDvn3HGMpJpWBg8tgJxr3NxNvg3AXxvXVPbRGJ"
const MAKER = "B8ttfFCJRyJivDLn19Q6uvndVCssTwkokLAgz22vyo1Q"
const GAS = "gasTzr94Pmp4Gf8vknQnqxeYxdgwFjbgdJa4msYRpnB"

function order(overrides: Record<string, unknown> = {}) {
  return swapV2OrderSchema.parse({
    mode: "manual",
    inputMint: USDC,
    outputMint: NVDAON,
    inAmount: "10000000",
    outAmount: "62957541",
    otherAmountThreshold: "62957541",
    swapMode: "ExactIn",
    slippageBps: 0,
    priceImpact: -1.188378769015639,
    priceImpactPct: "-0.01188378769015639",
    swapUsdValue: 10,
    routePlan: [],
    feeMint: USDC,
    feeBps: 119,
    platformFee: { feeBps: 10, feeMint: USDC },
    router: "jupiterz",
    transaction: "dHh4",
    transactionVersion: 0,
    requestId: "request-1",
    gasless: true,
    signatureFeeLamports: 15000,
    signatureFeePayer: MAKER,
    prioritizationFeeLamports: 0,
    prioritizationFeePayer: MAKER,
    rentFeeLamports: 1488440,
    rentFeePayer: GAS,
    taker: TAKER,
    quoteId: "quote-1",
    maker: MAKER,
    expireAt: "1796168027",
    ...overrides,
  })
}

describe("Swap V2 order mapping", () => {
  it("uses priceImpact as percentage points rather than multiplying it again", () => {
    expect(rfqPriceImpactPct(order())).toBeCloseTo(-1.188378769015639)
  })

  it("recomputes total venue fee in the input mint from top-level feeBps", () => {
    expect(rfqVenueFee(order())).toEqual({
      bps: 119,
      amountAtomic: "119000",
      mint: USDC,
    })
    const quote = rfqOrderToQuote(order(), (mint) =>
      mint === USDC ? 6 : mint === NVDAON ? 9 : null
    )
    expect(quote.platformFee).toBeNull()
    expect(quote.venueFee).toEqual({
      bps: 119,
      amountAtomic: "119000",
      mint: USDC,
      decimals: 6,
    })
    expect(quote.minOutAtomic).toBe("62957541")
  })

  it("computes decimal bps fees exactly by floor", () => {
    expect(feeAtomicForBps(1_000_000n, 2.5)).toBe(250n)
    expect(feeAtomicForBps(1n, 20)).toBe(0n)
  })

  it("falls back to output-mint math when Jupiter chooses the output fee mint", () => {
    const sell = order({ feeMint: NVDAON, feeBps: 20 })
    expect(rfqVenueFee(sell)?.amountAtomic).toBe("125915")
  })

  it("omits network and rent lines paid by the maker or gas wallet", () => {
    expect(
      rfqFeeLines({ order: order(), owner: TAKER, feeDecimals: 6 })
    ).toEqual([
      {
        kind: "venue",
        label: "Jupiter swap fee (1.19%)",
        amountAtomic: 119000n,
        mint: USDC,
        decimals: 6,
        bps: 119,
      },
    ])
  })

  it("includes network and rent lines only when the taker pays them", () => {
    const userPays = order({
      signatureFeePayer: TAKER,
      prioritizationFeePayer: TAKER,
      prioritizationFeeLamports: 2000,
      rentFeePayer: TAKER,
    })
    const lines = rfqFeeLines({ order: userPays, owner: TAKER, feeDecimals: 6 })
    expect(lines.map((line) => line.kind)).toEqual([
      "venue",
      "priority",
      "rent",
    ])
    expect(lines[1]?.amountAtomic).toBe(17_000n)
    expect(lines[2]?.amountAtomic).toBe(1_488_440n)
  })

  it("parses unix-second, unix-millisecond, and ISO expiry forms", () => {
    expect(rfqExpiryMs("1796168027")).toBe(1_796_168_027_000)
    expect(rfqExpiryMs("1796168027000")).toBe(1_796_168_027_000)
    expect(rfqExpiryMs("2026-12-01T20:00:00.000Z")).toBe(
      Date.parse("2026-12-01T20:00:00.000Z")
    )
  })

  it("parses execute success and failure responses", () => {
    expect(
      swapV2ExecuteSchema.parse({
        status: "Success",
        signature: "sig",
        slot: "123",
        code: 0,
      }).status
    ).toBe("Success")
    expect(
      swapV2ExecuteSchema.parse({
        status: "Failed",
        error: "quote expired",
        code: -2003,
      }).code
    ).toBe(-2003)
  })
})
