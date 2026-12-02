// Wire DTOs for the market, position, preview, and lend-build contracts
// (design §6.3, §7.1, §7.3). Pure. bigint never crosses JSON: every bigint
// field is a decimal string, with explicit converters (no global BigInt
// serializer). Clients parse every response with these schemas before
// converting, so a malformed payload fails at the hook with a typed error.
import { z } from "zod"

import { MARKET_IDS, parseAssetId } from "@/lib/markets/ids"
import type {
  ActionLeg,
  AssetMarket,
  BuildRequest,
  FeeLine,
  PositionLeg,
  TxPreview,
  VenuePosition,
} from "@/lib/markets/types"

export const U64_MAX = 18_446_744_073_709_551_615n

const DIGITS = /^\d{1,20}$/

// ---------------------------------------------------------------------------
// Shared pieces

/** An unsigned on-chain amount: 1–20 digits, at most u64 max. */
export const atomicString = z
  .string()
  .regex(DIGITS)
  // The regex is re-checked because zod runs refinements after a failed
  // regex, and BigInt() throws on non-digit input.
  .refine((s) => DIGITS.test(s) && BigInt(s) <= U64_MAX, "exceeds u64")

/** Prices (USD × 1e15), bps, and health factors: may exceed u64. */
export const signedScaled = z.string().regex(/^-?\d{1,40}$/)

export const base58Address = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/)
export const base58Signature = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{86,88}$/)
export const marketIdSchema = z.enum(MARKET_IDS)
export const assetIdSchema = z
  .string()
  .regex(
    /^(kamino-xstocks|kamino-main|jupiter-lend):[1-9A-HJ-NP-Za-km-z0-9]{1,44}$/
  )

const protocolSchema = z.enum(["kamino", "jupiter"])
const venueLabelSchema = z.enum(["Kamino", "Jupiter Lend"])
const nullableAtomic = atomicString.nullable()
const nullableScaled = signedScaled.nullable()

function big(s: string): bigint {
  return BigInt(s)
}
function bigOrNull(s: string | null): bigint | null {
  return s === null ? null : BigInt(s)
}
function str(b: bigint): string {
  return b.toString()
}
function strOrNull(b: bigint | null): string | null {
  return b === null ? null : b.toString()
}

// ---------------------------------------------------------------------------
// Token, market

export const tokenRefSchema = z.object({
  symbol: z.string(),
  name: z.string(),
  mint: base58Address,
  decimals: z.number().int().min(0).max(255),
  tokenProgram: z.enum(["token", "token-2022"]),
  logo: z.string().nullable(),
})

export const assetMarketDtoSchema = z.object({
  id: assetIdSchema,
  marketId: marketIdSchema,
  venue: protocolSchema,
  venueLabel: venueLabelSchema,
  kind: z.enum(["kamino-reserve", "jupiter-vault", "jupiter-earn"]),
  ref: z.string(),
  group: z.enum(["xstocks", "stables", "main", "lsts", "earn", "vaults"]),
  token: tokenRefSchema,
  debtToken: tokenRefSchema.nullable(),
  isXStock: z.boolean(),
  kaminoOnly: z.boolean(),
  priceScaled: signedScaled,
  liquidationPriceScaled: signedScaled,
  priceValid: z.boolean(),
  debtPriceScaled: nullableScaled,
  totalDepositsAtomic: atomicString,
  totalBorrowsAtomic: atomicString,
  depositsUsd: z.number(),
  borrowsUsd: z.number(),
  maxLtvBps: signedScaled,
  liquidationThresholdBps: signedScaled,
  borrowFactorBps: signedScaled,
  depositApy: z.number(),
  borrowApy: z.number().nullable(),
  canDeposit: z.boolean(),
  canBorrow: z.boolean(),
  depositCapRemainingAtomic: nullableAtomic,
  borrowCapRemainingAtomic: nullableAtomic,
  availableLiquidityAtomic: atomicString,
  minimumBorrowAtomic: nullableAtomic,
  cantleBorrowFeeBps: z.number(),
  venueBorrowFeeBps: z.number(),
})
export type AssetMarketDto = z.infer<typeof assetMarketDtoSchema>

export function assetMarketToDto(m: AssetMarket): AssetMarketDto {
  return {
    ...m,
    priceScaled: str(m.priceScaled),
    liquidationPriceScaled: str(m.liquidationPriceScaled),
    debtPriceScaled: strOrNull(m.debtPriceScaled),
    totalDepositsAtomic: str(m.totalDepositsAtomic),
    totalBorrowsAtomic: str(m.totalBorrowsAtomic),
    maxLtvBps: str(m.maxLtvBps),
    liquidationThresholdBps: str(m.liquidationThresholdBps),
    borrowFactorBps: str(m.borrowFactorBps),
    depositCapRemainingAtomic: strOrNull(m.depositCapRemainingAtomic),
    borrowCapRemainingAtomic: strOrNull(m.borrowCapRemainingAtomic),
    availableLiquidityAtomic: str(m.availableLiquidityAtomic),
    minimumBorrowAtomic: strOrNull(m.minimumBorrowAtomic),
  }
}

export function assetMarketFromDto(d: AssetMarketDto): AssetMarket {
  return {
    ...d,
    priceScaled: big(d.priceScaled),
    liquidationPriceScaled: big(d.liquidationPriceScaled),
    debtPriceScaled: bigOrNull(d.debtPriceScaled),
    totalDepositsAtomic: big(d.totalDepositsAtomic),
    totalBorrowsAtomic: big(d.totalBorrowsAtomic),
    maxLtvBps: big(d.maxLtvBps),
    liquidationThresholdBps: big(d.liquidationThresholdBps),
    borrowFactorBps: big(d.borrowFactorBps),
    depositCapRemainingAtomic: bigOrNull(d.depositCapRemainingAtomic),
    borrowCapRemainingAtomic: bigOrNull(d.borrowCapRemainingAtomic),
    availableLiquidityAtomic: big(d.availableLiquidityAtomic),
    minimumBorrowAtomic: bigOrNull(d.minimumBorrowAtomic),
  }
}

// ---------------------------------------------------------------------------
// Positions

export const positionLegDtoSchema = z.object({
  assetId: assetIdSchema,
  registered: z.boolean(),
  token: tokenRefSchema,
  amountAtomic: atomicString,
  priceScaled: signedScaled,
  liquidationPriceScaled: signedScaled,
  priceValid: z.boolean(),
  weightBps: signedScaled,
  maxLtvBps: signedScaled,
})
export type PositionLegDto = z.infer<typeof positionLegDtoSchema>

export function legToDto(l: PositionLeg): PositionLegDto {
  return {
    ...l,
    amountAtomic: str(l.amountAtomic),
    priceScaled: str(l.priceScaled),
    liquidationPriceScaled: str(l.liquidationPriceScaled),
    weightBps: str(l.weightBps),
    maxLtvBps: str(l.maxLtvBps),
  }
}

export function legFromDto(d: PositionLegDto): PositionLeg {
  return {
    ...d,
    amountAtomic: big(d.amountAtomic),
    priceScaled: big(d.priceScaled),
    liquidationPriceScaled: big(d.liquidationPriceScaled),
    weightBps: big(d.weightBps),
    maxLtvBps: big(d.maxLtvBps),
  }
}

export const venuePositionDtoSchema = z.object({
  id: z.string(),
  marketId: marketIdSchema,
  venue: protocolSchema,
  venueLabel: venueLabelSchema,
  handle: z.string(),
  deposits: z.array(positionLegDtoSchema),
  borrows: z.array(positionLegDtoSchema),
  healthFactorBps: nullableScaled,
  hasUnregisteredLegs: z.boolean(),
  netValueUsd: z.number(),
  restricted: z.boolean(),
})
export type VenuePositionDto = z.infer<typeof venuePositionDtoSchema>

export function positionToDto(p: VenuePosition): VenuePositionDto {
  return {
    ...p,
    deposits: p.deposits.map(legToDto),
    borrows: p.borrows.map(legToDto),
    healthFactorBps: strOrNull(p.healthFactorBps),
  }
}

export function positionFromDto(d: VenuePositionDto): VenuePosition {
  return {
    ...d,
    deposits: d.deposits.map(legFromDto),
    borrows: d.borrows.map(legFromDto),
    healthFactorBps: bigOrNull(d.healthFactorBps),
  }
}

// ---------------------------------------------------------------------------
// Preview

export const feeLineDtoSchema = z.object({
  kind: z.enum([
    "cantle_origination",
    "cantle_swap",
    "venue",
    "priority",
    "rent",
  ]),
  label: z.string(),
  amountAtomic: atomicString,
  mint: base58Address.nullable(),
  decimals: z.number().int().min(0).max(255),
  bps: z.number().nullable(),
})
export type FeeLineDto = z.infer<typeof feeLineDtoSchema>

export function feeLineToDto(l: FeeLine): FeeLineDto {
  return { ...l, amountAtomic: str(l.amountAtomic) }
}

export function feeLineFromDto(d: FeeLineDto): FeeLine {
  return { ...d, amountAtomic: big(d.amountAtomic) }
}

export const simulationResultSchema = z.object({
  ok: z.boolean(),
  unitsConsumed: z.number().nullable(),
  error: z.string().nullable(),
  complete: z.boolean(),
})

export const txPreviewDtoSchema = z.object({
  lines: z.array(feeLineDtoSchema),
  healthBeforeBps: nullableScaled,
  healthAfterBps: nullableScaled,
  liquidationPriceAfterScaled: nullableScaled,
  liquidationPriceAssetId: assetIdSchema.nullable(),
  borrowApyBefore: z.number().nullable(),
  borrowApyAfter: z.number().nullable(),
  netReceivedAtomic: nullableAtomic,
  simulation: simulationResultSchema,
  txBytes: z.array(z.number().int().nonnegative()),
})
export type TxPreviewDto = z.infer<typeof txPreviewDtoSchema>

export function previewToDto(p: TxPreview): TxPreviewDto {
  return {
    ...p,
    lines: p.lines.map(feeLineToDto),
    healthBeforeBps: strOrNull(p.healthBeforeBps),
    healthAfterBps: strOrNull(p.healthAfterBps),
    liquidationPriceAfterScaled: strOrNull(p.liquidationPriceAfterScaled),
    netReceivedAtomic: strOrNull(p.netReceivedAtomic),
  }
}

export function previewFromDto(d: TxPreviewDto): TxPreview {
  return {
    ...d,
    lines: d.lines.map(feeLineFromDto),
    healthBeforeBps: bigOrNull(d.healthBeforeBps),
    healthAfterBps: bigOrNull(d.healthAfterBps),
    liquidationPriceAfterScaled: bigOrNull(d.liquidationPriceAfterScaled),
    netReceivedAtomic: bigOrNull(d.netReceivedAtomic),
  }
}

/** Identical to `BuiltTransaction`, already JSON-safe. */
export const builtTransactionDtoSchema = z.object({
  transaction: z.string().min(1),
  blockhash: z.string().min(1),
  lastValidBlockHeight: z.number().int().nonnegative(),
  protocol: protocolSchema.optional(),
  label: z.string().optional(),
})
export type BuiltTransactionDto = z.infer<typeof builtTransactionDtoSchema>

export const lendBuildResponseSchema = z.object({
  txs: z.array(builtTransactionDtoSchema),
  preview: txPreviewDtoSchema,
  jupiterNftId: z.number().int().nonnegative().optional(),
})
export type LendBuildResponse = z.infer<typeof lendBuildResponseSchema>

// ---------------------------------------------------------------------------
// Pools (design §7.2): no bigint, so the DTO is the domain type.

export const poolSummaryDtoSchema = z.object({
  marketId: marketIdSchema,
  label: z.string(),
  venue: protocolSchema,
  kind: z.enum(["market", "vault", "earn"]),
  ref: z.string().nullable(),
  assets: z.array(tokenRefSchema).max(4),
  assetCount: z.number().int().nonnegative(),
  tvlUsd: z.number(),
  yourEquityUsd: z.number().nullable(),
})
export type PoolSummaryDto = z.infer<typeof poolSummaryDtoSchema>

// ---------------------------------------------------------------------------
// Lend build request (design §7.1, §7.3)

export const actionLegSchema = z.object({
  action: z.enum(["deposit", "withdraw", "borrow", "repay"]),
  assetId: assetIdSchema,
  amountAtomic: atomicString,
  max: z.boolean().default(false),
})

const ALLOWED_PAIRS: ReadonlySet<string> = new Set([
  "deposit>borrow",
  "repay>withdraw",
])

export const lendBuildRequest = z
  .object({
    owner: base58Address,
    marketId: marketIdSchema,
    primary: actionLegSchema,
    secondary: actionLegSchema.optional(),
    termsVersion: z.string().min(1).max(32),
  })
  .superRefine((r, ctx) => {
    const legs: [string, typeof r.primary][] = [["primary", r.primary]]
    if (r.secondary) legs.push(["secondary", r.secondary])
    for (const [name, leg] of legs) {
      if (parseAssetId(leg.assetId)?.marketId !== r.marketId) {
        ctx.addIssue({
          code: "custom",
          path: [name, "assetId"],
          message: "assetId does not belong to marketId",
        })
      }
      if (leg.max && leg.action !== "withdraw" && leg.action !== "repay") {
        ctx.addIssue({
          code: "custom",
          path: [name, "max"],
          message: "max is only allowed on withdraw or repay",
        })
      }
      if (
        !leg.max &&
        DIGITS.test(leg.amountAtomic) &&
        BigInt(leg.amountAtomic) === 0n
      ) {
        ctx.addIssue({
          code: "custom",
          path: [name, "amountAtomic"],
          message: "amount must be greater than 0",
        })
      }
    }
    if (
      r.secondary &&
      !ALLOWED_PAIRS.has(`${r.primary.action}>${r.secondary.action}`)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["secondary", "action"],
        message: "only deposit→borrow or repay→withdraw pairs are allowed",
      })
    }
  })
export type LendBuildRequestInput = z.input<typeof lendBuildRequest>
export type LendBuildRequest = z.output<typeof lendBuildRequest>

function legFromRequest(l: LendBuildRequest["primary"]): ActionLeg {
  return { ...l, amountAtomic: big(l.amountAtomic) }
}

/** A parsed request as the adapter's `BuildRequest` (termsVersion is the guard's). */
export function buildRequestFromDto(r: LendBuildRequest): BuildRequest {
  return {
    owner: r.owner,
    marketId: r.marketId,
    primary: legFromRequest(r.primary),
    ...(r.secondary ? { secondary: legFromRequest(r.secondary) } : {}),
  }
}

/** The client side: a `BuildRequest` plus the accepted terms version as JSON. */
export function buildRequestToDto(
  r: BuildRequest,
  termsVersion: string
): LendBuildRequestInput {
  const leg = (l: ActionLeg) => ({ ...l, amountAtomic: str(l.amountAtomic) })
  return {
    owner: r.owner,
    marketId: r.marketId,
    primary: leg(r.primary),
    ...(r.secondary ? { secondary: leg(r.secondary) } : {}),
    termsVersion,
  }
}
