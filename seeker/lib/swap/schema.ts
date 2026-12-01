// Request and response schemas for the swap routes (design §7.1, §7.2).
// Pure: the routes parse requests with it, the hooks parse responses.
import { z } from "zod"

import {
  atomicString,
  base58Address,
  builtTransactionDtoSchema,
  feeLineDtoSchema,
  simulationResultSchema,
} from "@/lib/markets/dto"

export const slippageBpsSchema = z.number().int().min(1).max(300)

export const swapQuoteQuery = z
  .object({
    input: base58Address,
    output: base58Address,
    amount: atomicString.refine((a) => BigInt(a) > 0n),
    slippageBps: z.coerce.number().pipe(slippageBpsSchema),
  })
  .refine((q) => q.input !== q.output)

export const swapBuildRequest = z
  .object({
    owner: base58Address,
    inputMint: base58Address,
    outputMint: base58Address,
    amountAtomic: atomicString.refine((a) => BigInt(a) > 0n),
    slippageBps: slippageBpsSchema,
    termsVersion: z.string().min(1).max(32),
  })
  .refine((r) => r.inputMint !== r.outputMint)
export type SwapBuildRequestDto = z.infer<typeof swapBuildRequest>

export const swapQuoteDtoSchema = z.object({
  inputMint: base58Address,
  outputMint: base58Address,
  inAmountAtomic: atomicString,
  outAmountAtomic: atomicString,
  minOutAtomic: atomicString,
  priceImpactPct: z.number(),
  routeLabel: z.string(),
  platformFee: z
    .object({
      bps: z.number(),
      amountAtomic: atomicString,
      mint: base58Address,
    })
    .nullable(),
  swapUsdValue: z.number().nullable(),
  contextSlot: z.number(),
})
export type SwapQuoteDto = z.infer<typeof swapQuoteDtoSchema>

export const swapPreviewDtoSchema = swapQuoteDtoSchema.extend({
  lines: z.array(feeLineDtoSchema),
  simulation: simulationResultSchema,
  txBytes: z.array(z.number().int().nonnegative()),
})
export type SwapPreviewDto = z.infer<typeof swapPreviewDtoSchema>

export const swapBuildResponseSchema = z.object({
  txs: z.array(builtTransactionDtoSchema).length(1),
  preview: swapPreviewDtoSchema,
})
export type SwapBuildResponse = z.infer<typeof swapBuildResponseSchema>
