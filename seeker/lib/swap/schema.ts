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
  /** Cantle's own platform fee. Null on RFQ/meta execution, where the
   * current Jupiter referral minimum makes Cantle's configured 20 bps fee
   * unsupported; never use this field for Jupiter's own venue fee. */
  platformFee: z
    .object({
      bps: z.number(),
      amountAtomic: atomicString,
      mint: base58Address,
    })
    .nullable(),
  /** Jupiter/Swap-V2 venue fee embedded in a meta-aggregator order. */
  venueFee: z
    .object({
      bps: z.number(),
      amountAtomic: atomicString,
      mint: base58Address,
      decimals: z.number().int().min(0).max(255),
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

export const swapManagedOrderSchema = z.object({
  transaction: z.string().min(1),
  requestId: z.string().min(1),
  expireAt: z.string().nullable(),
  lastValidBlockHeight: z.number().int().nonnegative().nullable(),
  /** Server HMAC binding requestId to owner/input/output compliance metadata. */
  proof: z.string().min(1),
})
export type SwapManagedOrderDto = z.infer<typeof swapManagedOrderSchema>

/** Internal execution envelope. The UI renders one swap flow and never
 * exposes which pipeline backed it; the client needs the discriminator only
 * to choose sign-and-broadcast versus sign-and-return-for-managed-execution. */
export const swapExecutionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("broadcast"),
    txs: z.array(builtTransactionDtoSchema).length(1),
  }),
  z.object({
    kind: z.literal("managed"),
    order: swapManagedOrderSchema,
  }),
])
export type SwapExecutionDto = z.infer<typeof swapExecutionSchema>

export const swapBuildResponseSchema = z.object({
  execution: swapExecutionSchema,
  preview: swapPreviewDtoSchema,
})
export type SwapBuildResponse = z.infer<typeof swapBuildResponseSchema>

export const swapExecuteRequestSchema = z.object({
  owner: base58Address,
  inputMint: base58Address,
  outputMint: base58Address,
  signedTransaction: z.string().min(32),
  requestId: z.string().min(1),
  proof: z.string().min(1),
  termsVersion: z.string().min(1).max(32),
})
export type SwapExecuteRequestDto = z.infer<typeof swapExecuteRequestSchema>

export const swapExecuteResponseSchema = z.object({
  status: z.enum(["Success", "Failed"]),
  signature: z.string().nullable(),
  slot: z.string().nullable(),
  error: z.string().nullable(),
  code: z.number(),
  totalInputAmount: atomicString.nullable(),
  inputAmountResult: atomicString.nullable(),
  outputAmountResult: atomicString.nullable(),
  totalOutputAmount: atomicString.nullable(),
})
export type SwapExecuteResponseDto = z.infer<typeof swapExecuteResponseSchema>
