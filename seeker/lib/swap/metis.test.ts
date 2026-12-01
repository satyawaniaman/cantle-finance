import { describe, expect, test } from "bun:test"

import { encodeSetComputeUnitLimit } from "@/lib/solana/compute-budget"
import { COMPUTE_BUDGET_PROGRAM_ID } from "@/lib/solana/constants"
import {
  CU_FALLBACK,
  CU_MAX,
  CU_MIN,
  metisQuoteSchema,
  orderedSwapIxs,
  quoteToDto,
  swapCuLimit,
  swapFeeLines,
  swapInstructionsSchema,
} from "@/lib/swap/metis"

const ix = (programId: string, tag: number) => ({
  programId,
  accounts: [],
  data: Buffer.from([tag]).toString("base64"),
})
const P = "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4"

function instructions(extra: Record<string, unknown> = {}) {
  return swapInstructionsSchema.parse({
    computeBudgetInstructions: [],
    otherInstructions: [ix(P, 1)],
    setupInstructions: [ix(P, 2)],
    swapInstruction: ix(P, 3),
    cleanupInstruction: ix(P, 4),
    addressLookupTableAddresses: [],
    ...extra,
  })
}

const QUOTE = {
  inputMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  outputMint: "So11111111111111111111111111111111111111112",
  inAmount: "1000000",
  outAmount: "6000000",
  otherAmountThreshold: "5970000",
  swapMode: "ExactIn",
  priceImpactPct: "0.0012",
  platformFee: { amount: "12000", feeBps: 20 },
  routePlan: [
    { swapInfo: { label: "Whirlpool" } },
    { swapInfo: { label: "Whirlpool" } },
  ],
  contextSlot: 1,
  swapUsdValue: "1.0",
}

describe("swapCuLimit", () => {
  test("uses Jupiter's limit × 1.1, clamped", () => {
    expect(swapCuLimit(instructions({ computeUnitLimit: 300_000 }))).toBe(
      330_000
    )
    expect(swapCuLimit(instructions({ computeUnitLimit: 10_000 }))).toBe(CU_MIN)
    expect(swapCuLimit(instructions({ computeUnitLimit: 2_000_000 }))).toBe(
      CU_MAX
    )
  })
  test("reads the SetComputeUnitLimit ix, else falls back", () => {
    const cb = {
      programId: COMPUTE_BUDGET_PROGRAM_ID,
      accounts: [],
      data: Buffer.from(encodeSetComputeUnitLimit(400_000)).toString("base64"),
    }
    expect(swapCuLimit(instructions({ computeBudgetInstructions: [cb] }))).toBe(
      440_000
    )
    expect(swapCuLimit(instructions())).toBe(CU_FALLBACK)
  })
})

describe("orderedSwapIxs", () => {
  test("other, setup, swap, cleanup; no compute-budget ix", () => {
    const s = instructions({
      otherInstructions: [ix(COMPUTE_BUDGET_PROGRAM_ID, 2), ix(P, 1)],
    })
    expect(orderedSwapIxs(s).map((i) => i.data[0])).toEqual([1, 2, 3, 4])
  })
})

describe("quote and fee lines", () => {
  test("platform fee in the output mint, impact in percent", () => {
    const dto = quoteToDto(metisQuoteSchema.parse(QUOTE))
    expect(dto.platformFee).toEqual({
      bps: 20,
      amountAtomic: "12000",
      mint: QUOTE.outputMint,
    })
    expect(dto.priceImpactPct).toBeCloseTo(0.12)
    expect(dto.routeLabel).toBe("Whirlpool")
    expect(dto.minOutAtomic).toBe("5970000")
  })
  test("no fee → no Cantle line; network fee always", () => {
    const dto = quoteToDto(
      metisQuoteSchema.parse({ ...QUOTE, platformFee: null })
    )
    expect(dto.platformFee).toBeNull()
    const lines = swapFeeLines({
      quote: dto,
      outputDecimals: 9,
      outputSymbol: "SOL",
      cuLimit: 400_000,
      priorityMicroLamports: 10_000n,
    })
    expect(lines.map((l) => l.kind)).toEqual(["priority"])
    expect(lines[0].amountAtomic).toBe(5_000n + 4_000n)
  })
  test("fee line carries the quoted amount and bps", () => {
    const dto = quoteToDto(metisQuoteSchema.parse(QUOTE))
    const [fee] = swapFeeLines({
      quote: dto,
      outputDecimals: 9,
      outputSymbol: "SOL",
      cuLimit: 200_000,
      priorityMicroLamports: 0n,
    })
    expect(fee.kind).toBe("cantle_swap")
    expect(fee.amountAtomic).toBe(12_000n)
    expect(fee.bps).toBe(20)
  })
})
