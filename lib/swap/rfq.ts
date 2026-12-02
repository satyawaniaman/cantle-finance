// Pure Jupiter Swap V2 meta-aggregator (`/order` + `/execute`) schemas and
// mapping helpers. The server module performs network IO; these functions are
// dependency-free so expiry, fee and error semantics are testable.
import { z } from "zod"

import type { FeeLine } from "@/lib/markets/types"
import type { SwapQuoteDto } from "@/lib/swap/schema"

const amount = z.string().regex(/^\d{1,30}$/)
const nullableString = z.string().nullable().optional()

const routePlanStepSchema = z
  .object({
    swapInfo: z.object({ label: z.string().optional() }).passthrough(),
  })
  .passthrough()

export const swapV2OrderSchema = z
  .object({
    mode: z.string().optional(),
    inputMint: z.string(),
    outputMint: z.string(),
    inAmount: amount,
    outAmount: amount,
    otherAmountThreshold: amount.optional(),
    swapMode: z.string().optional(),
    slippageBps: z.number().optional(),
    priceImpact: z.number().optional(),
    priceImpactPct: z.union([z.string(), z.number()]).optional(),
    inUsdValue: z.number().optional(),
    outUsdValue: z.number().optional(),
    swapUsdValue: z.number().optional(),
    routePlan: z.array(routePlanStepSchema).optional().default([]),
    feeMint: z.string().nullable().optional(),
    feeBps: z.number().nullable().optional(),
    platformFee: z
      .object({
        amount: amount.optional(),
        feeBps: z.number().optional(),
        feeMint: z.string().optional(),
      })
      .nullable()
      .optional(),
    router: z.string().optional(),
    transaction: z.string().nullable().optional(),
    transactionVersion: z.number().optional(),
    requestId: z.string().min(1),
    lastValidBlockHeight: z
      .union([z.string(), z.number()])
      .nullable()
      .optional(),
    gasless: z.boolean().optional(),
    signatureFeeLamports: z.number().nullable().optional(),
    signatureFeePayer: nullableString,
    prioritizationFeeLamports: z.number().nullable().optional(),
    prioritizationFeePayer: nullableString,
    rentFeeLamports: z.number().nullable().optional(),
    rentFeePayer: nullableString,
    taker: z.string().nullable().optional(),
    quoteId: z.string().optional(),
    maker: z.string().optional(),
    expireAt: z.string().nullable().optional(),
    errorCode: z.number().optional(),
    errorMessage: z.string().optional(),
    error: z.string().optional(),
  })
  .passthrough()
export type SwapV2Order = z.infer<typeof swapV2OrderSchema>

export const swapV2ExecuteSchema = z
  .object({
    status: z.enum(["Success", "Failed"]),
    signature: z.string().optional(),
    slot: z.union([z.string(), z.number()]).optional(),
    error: z.string().nullable().optional(),
    code: z.number().optional(),
    totalInputAmount: amount.optional(),
    inputAmountResult: amount.optional(),
    outputAmountResult: amount.optional(),
    totalOutputAmount: amount.optional(),
    swapEvents: z.array(z.unknown()).optional(),
  })
  .passthrough()
export type SwapV2Execute = z.infer<typeof swapV2ExecuteSchema>

function numberOrNull(
  value: string | number | null | undefined
): number | null {
  if (value === null || value === undefined) return null
  const n = typeof value === "number" ? value : Number(value)
  return Number.isFinite(n) ? n : null
}

/** Swap V2 `priceImpact` is already percentage points; the deprecated
 * `priceImpactPct` is a decimal ratio like Metis. */
export function rfqPriceImpactPct(order: SwapV2Order): number {
  if (
    typeof order.priceImpact === "number" &&
    Number.isFinite(order.priceImpact)
  ) {
    return order.priceImpact
  }
  return (numberOrNull(order.priceImpactPct) ?? 0) * 100
}

export function rfqRouteLabel(order: SwapV2Order): string {
  const labels = [
    ...new Set(
      (order.routePlan ?? [])
        .map((step) => step.swapInfo.label)
        .filter((label): label is string => !!label)
    ),
  ]
  return labels.length > 0 ? labels.join(" → ") : "Jupiter"
}

/** floor(base × bps / 10_000), preserving decimal bps without float money math. */
export function feeAtomicForBps(base: bigint, bps: number): bigint {
  if (!Number.isFinite(bps) || bps <= 0 || base <= 0n) return 0n
  // Six decimal places is far beyond Jupiter's advertised integer/one-decimal
  // fee precision and keeps the product exact for all realistic u64 amounts.
  const scaled = BigInt(Math.round(bps * 1_000_000))
  return (base * scaled) / 10_000_000_000n
}

/** Recomputes the total Swap V2 fee in the response's `feeMint`. Jupiter's
 * live RFQ responses often omit `platformFee.amount`, so echoing it would
 * hide the gasless-support recoup included in top-level `feeBps`. */
export function rfqVenueFee(order: SwapV2Order): {
  bps: number
  amountAtomic: string
  mint: string
} | null {
  const bps = order.feeBps ?? order.platformFee?.feeBps ?? 0
  const mint = order.feeMint ?? order.platformFee?.feeMint ?? null
  if (!mint || bps <= 0) return null
  const base =
    mint === order.inputMint
      ? BigInt(order.inAmount)
      : mint === order.outputMint
        ? BigInt(order.outAmount)
        : null
  const amountAtomic =
    base !== null
      ? feeAtomicForBps(base, bps)
      : order.platformFee?.amount
        ? BigInt(order.platformFee.amount)
        : null
  if (amountAtomic === null) return null
  return { bps, amountAtomic: amountAtomic.toString(), mint }
}

export function rfqOrderToQuote(
  order: SwapV2Order,
  decimalsForMint: (mint: string) => number | null
): SwapQuoteDto {
  const minOut =
    order.otherAmountThreshold ??
    (order.slippageBps === 0 ? order.outAmount : null)
  if (!minOut) throw new Error("Swap V2 order is missing minimum output")
  const venue = rfqVenueFee(order)
  const venueDecimals = venue ? decimalsForMint(venue.mint) : null
  if (venue && venueDecimals === null) {
    throw new Error("Swap V2 order returned an unknown fee mint")
  }
  return {
    inputMint: order.inputMint,
    outputMint: order.outputMint,
    inAmountAtomic: order.inAmount,
    outAmountAtomic: order.outAmount,
    minOutAtomic: minOut,
    priceImpactPct: rfqPriceImpactPct(order),
    routeLabel: rfqRouteLabel(order),
    platformFee: null,
    venueFee:
      venue && venueDecimals !== null
        ? { ...venue, decimals: venueDecimals }
        : null,
    swapUsdValue:
      order.swapUsdValue ?? order.inUsdValue ?? order.outUsdValue ?? null,
    contextSlot: 0,
  }
}

/** User-paid fee lines for a managed order. Fees paid by a market maker or
 * Jupiter gas wallet are not user costs and are deliberately omitted. */
export function rfqFeeLines(args: {
  order: SwapV2Order
  owner: string
  feeDecimals: number | null
}): FeeLine[] {
  const lines: FeeLine[] = []
  const venue = rfqVenueFee(args.order)
  if (venue && args.feeDecimals !== null) {
    lines.push({
      kind: "venue",
      label: `Jupiter swap fee (${(venue.bps / 100).toFixed(2)}%)`,
      amountAtomic: BigInt(venue.amountAtomic),
      mint: venue.mint,
      decimals: args.feeDecimals,
      bps: venue.bps,
    })
  }

  const ownerPaid = (payer: string | null | undefined) => payer === args.owner
  const network =
    (ownerPaid(args.order.signatureFeePayer)
      ? BigInt(args.order.signatureFeeLamports ?? 0)
      : 0n) +
    (ownerPaid(args.order.prioritizationFeePayer)
      ? BigInt(args.order.prioritizationFeeLamports ?? 0)
      : 0n)
  if (network > 0n) {
    lines.push({
      kind: "priority",
      label: "Network fee",
      amountAtomic: network,
      mint: null,
      decimals: 9,
      bps: null,
    })
  }
  if (
    ownerPaid(args.order.rentFeePayer) &&
    (args.order.rentFeeLamports ?? 0) > 0
  ) {
    lines.push({
      kind: "rent",
      label: "Token account rent",
      amountAtomic: BigInt(args.order.rentFeeLamports ?? 0),
      mint: null,
      decimals: 9,
      bps: null,
    })
  }
  return lines
}

/** Parses RFQ `expireAt`, which live responses encode as a unix-seconds
 * string; ISO strings and millisecond numbers are accepted defensively. */
export function rfqExpiryMs(
  expireAt: string | null | undefined
): number | null {
  if (!expireAt) return null
  if (/^\d+(?:\.\d+)?$/.test(expireAt)) {
    const n = Number(expireAt)
    if (!Number.isFinite(n)) return null
    return n > 1_000_000_000_000 ? n : n * 1000
  }
  const parsed = Date.parse(expireAt)
  return Number.isFinite(parsed) ? parsed : null
}

export function rfqOrderError(order: SwapV2Order): string {
  return order.errorMessage ?? order.error ?? "No route found"
}

export function rfqLastValidBlockHeight(order: SwapV2Order): number | null {
  const value = order.lastValidBlockHeight
  if (value === null || value === undefined) return null
  const n = typeof value === "number" ? value : Number(value)
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null
}
