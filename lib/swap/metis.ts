// Pure parts of the Jupiter Metis swap (design §13): the quote parser, the
// CU limit rule, instruction decoding, and the preview lines. The fetches
// live in metis.server.ts.
import { PublicKey, TransactionInstruction } from "@solana/web3.js"
import { z } from "zod"

import type { FeeLine } from "@/lib/markets/types"
import type { SwapQuoteDto } from "@/lib/swap/schema"
import { decodeComputeBudgetIx } from "@/lib/solana/compute-budget"
import { COMPUTE_BUDGET_PROGRAM_ID } from "@/lib/solana/constants"

export const CU_MIN = 200_000
export const CU_MAX = 1_400_000
export const CU_FALLBACK = 600_000
const BASE_SIGNATURE_LAMPORTS = 5_000n

const amount = z.string().regex(/^\d{1,20}$/)

/** The subset of a `/quote` response Cantle reads; the raw object is passed back as is. */
export const metisQuoteSchema = z
  .object({
    inputMint: z.string(),
    outputMint: z.string(),
    inAmount: amount,
    outAmount: amount,
    otherAmountThreshold: amount,
    swapMode: z.literal("ExactIn"),
    priceImpactPct: z.union([z.string(), z.number()]),
    platformFee: z
      .object({ amount: amount, feeBps: z.number() })
      .nullable()
      .optional(),
    routePlan: z.array(
      z.object({ swapInfo: z.object({ label: z.string().optional() }) })
    ),
    contextSlot: z.number().optional(),
    swapUsdValue: z.union([z.string(), z.number()]).nullable().optional(),
  })
  .passthrough()
export type MetisQuote = z.infer<typeof metisQuoteSchema>

const ixSchema = z.object({
  programId: z.string(),
  accounts: z.array(
    z.object({
      pubkey: z.string(),
      isSigner: z.boolean(),
      isWritable: z.boolean(),
    })
  ),
  data: z.string(),
})
export type MetisIx = z.infer<typeof ixSchema>

export const swapInstructionsSchema = z.object({
  computeBudgetInstructions: z.array(ixSchema).optional().default([]),
  otherInstructions: z.array(ixSchema).optional().default([]),
  setupInstructions: z.array(ixSchema).optional().default([]),
  swapInstruction: ixSchema,
  cleanupInstruction: ixSchema.nullable().optional(),
  addressLookupTableAddresses: z.array(z.string()).optional().default([]),
  computeUnitLimit: z.number().optional(),
})
export type SwapInstructions = z.infer<typeof swapInstructionsSchema>

export function toIx(ix: MetisIx): TransactionInstruction {
  return new TransactionInstruction({
    programId: new PublicKey(ix.programId),
    keys: ix.accounts.map((a) => ({
      pubkey: new PublicKey(a.pubkey),
      isSigner: a.isSigner,
      isWritable: a.isWritable,
    })),
    data: Buffer.from(ix.data, "base64"),
  })
}

/**
 * Venue instructions in Jupiter's documented order: other, setup, swap,
 * cleanup. Jupiter's compute-budget instructions are dropped (Cantle's go
 * first, added by composeV0).
 */
export function orderedSwapIxs(s: SwapInstructions): TransactionInstruction[] {
  return [
    ...s.otherInstructions,
    ...s.setupInstructions,
    s.swapInstruction,
    ...(s.cleanupInstruction ? [s.cleanupInstruction] : []),
  ]
    .filter((ix) => ix.programId !== COMPUTE_BUDGET_PROGRAM_ID)
    .map(toIx)
}

/**
 * Jupiter's simulated CU limit (the field, else its SetComputeUnitLimit ix)
 * × 1.1, clamped to [200_000, 1_400_000]; 600_000 when neither is present.
 */
export function swapCuLimit(s: SwapInstructions): number {
  let units = s.computeUnitLimit ?? null
  if (units === null) {
    for (const ix of s.computeBudgetInstructions) {
      try {
        const d = decodeComputeBudgetIx(Buffer.from(ix.data, "base64"))
        if (d.kind === "limit") units = d.units
      } catch {
        // Not a limit/price ix; ignore.
      }
    }
  }
  if (units === null || units <= 0) return CU_FALLBACK
  return Math.min(CU_MAX, Math.max(CU_MIN, Math.ceil((units * 11) / 10)))
}

function num(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null
  const n = typeof v === "number" ? v : Number(v)
  return Number.isFinite(n) ? n : null
}

export function routeLabel(q: MetisQuote): string {
  const labels = [
    ...new Set(
      q.routePlan.map((r) => r.swapInfo.label).filter((l): l is string => !!l)
    ),
  ]
  return labels.length > 0 ? labels.join(" → ") : "Jupiter"
}

export function quoteToDto(
  q: MetisQuote,
  feeMint = q.outputMint
): SwapQuoteDto {
  const fee = q.platformFee
  return {
    inputMint: q.inputMint,
    outputMint: q.outputMint,
    inAmountAtomic: q.inAmount,
    outAmountAtomic: q.outAmount,
    minOutAtomic: q.otherAmountThreshold,
    // Jupiter reports a fraction ("0.0012" = 0.12%); the DTO carries percent.
    priceImpactPct: (num(q.priceImpactPct) ?? 0) * 100,
    routeLabel: routeLabel(q),
    platformFee:
      fee && fee.feeBps > 0
        ? { bps: fee.feeBps, amountAtomic: fee.amount, mint: feeMint }
        : null,
    venueFee: null,
    swapUsdValue: num(q.swapUsdValue),
    contextSlot: q.contextSlot ?? 0,
  }
}

/**
 * Preview lines: Cantle's platform fee (output mint, only when charged)
 * and the network fee (base signature + priority, lamports).
 */
export function swapFeeLines(args: {
  quote: SwapQuoteDto
  outputDecimals: number
  outputSymbol: string
  /** Decimals of the direction-aware fee mint; defaults to outputDecimals. */
  feeDecimals?: number
  cuLimit: number
  priorityMicroLamports: bigint
}): FeeLine[] {
  const lines: FeeLine[] = []
  const fee = args.quote.platformFee
  if (fee) {
    lines.push({
      kind: "cantle_swap",
      label: `Cantle swap fee (${(fee.bps / 100).toFixed(2)}%)`,
      amountAtomic: BigInt(fee.amountAtomic),
      mint: fee.mint,
      decimals: args.feeDecimals ?? args.outputDecimals,
      bps: fee.bps,
    })
  }
  lines.push({
    kind: "priority",
    label: "Network fee",
    amountAtomic:
      BASE_SIGNATURE_LAMPORTS +
      (args.priorityMicroLamports * BigInt(args.cuLimit)) / 1_000_000n,
    mint: null,
    decimals: 9,
    bps: null,
  })
  return lines
}
