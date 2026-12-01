// bigint-free wire DTOs for the tokenized-stock read APIs. Pure: the server
// snapshot builder, route handlers, browser hooks and tests all share these
// schemas so malformed market data never reaches a component untyped.
import { z } from "zod"

import { parseMultiplier } from "@/lib/stocks/shares"

export const issuerIdSchema = z.enum([
  "xstocks",
  "ondo",
  "backpack",
  "robinhood",
  "coinbase",
  "bstocks",
  "shift",
])
export const chainIdSchema = z.enum([
  "solana",
  "ethereum",
  "base",
  "bnb",
  "robinhood",
])
export const assetKindSchema = z.enum(["stock", "etf", "commodity", "private"])
export const variantStatusSchema = z.enum([
  "verified",
  "unverified",
  "delisted",
])
export const variantReasonSchema = z.enum([
  "missing_data",
  "fingerprint_mismatch",
  "not_on_official_list",
  "paused",
  "no_route",
  "stale_price",
])
export const executionKindSchema = z.enum(["pool", "rfq"])
export const marketSessionSchema = z.enum(["regular", "extended", "closed"])
export const lendingVenueSchema = z.enum(["kamino", "jupiter"])

/** Decimal multiplier string accepted by the exact share-math parser. */
export const multiplierStringSchema = z
  .string()
  .regex(/^\d+(?:\.\d+)?$/)
  .refine((value) => {
    try {
      parseMultiplier(value)
      return true
    } catch {
      return false
    }
  }, "invalid multiplier")

const nullableNumber = z.number().nullable()
const nullableIsoString = z.string().nullable()

export const stockIssuerDisclosureSchema = z.object({
  id: issuerIdSchema,
  name: z.string(),
  short: z.string(),
  docs: z.string(),
  eligibility: z
    .object({
      text: z.string(),
      source: z.string(),
      checkedAt: z.string(),
    })
    .nullable(),
  blockedCountries: z.array(z.string()),
})
export type StockIssuerDisclosureDto = z.infer<
  typeof stockIssuerDisclosureSchema
>

export const stockVariantDtoSchema = z.object({
  variantId: z.string().min(1),
  ticker: z.string().min(1),
  issuer: issuerIdSchema,
  chain: chainIdSchema,
  address: z.string().min(1),
  symbol: z.string().min(1),
  decimals: z.number().int().min(0).max(255),
  tokenProgram: z.enum(["token", "token-2022"]).nullable(),
  status: variantStatusSchema,
  executable: z.boolean(),
  lending: z.array(lendingVenueSchema),
  multiplier: multiplierStringSchema,
  priceUsdPerToken: nullableNumber,
  pricePerRealShareUsd: nullableNumber,
  premiumBps: nullableNumber,
  depthUsd: nullableNumber,
  observedAt: z.string(),
  reasons: z.array(variantReasonSchema),
  executionKind: executionKindSchema.nullable(),
  tradingStatus: z.string().nullable(),
  redemption: z
    .object({
      supported: z.boolean().nullable(),
      method: z.string().nullable(),
    })
    .nullable(),
  /** rwas fallback market data for the signed-off stocks/24h coverage gaps.
   * These are provenance/fallback values only; they are never fresh primary
   * prices when the stocks/24h row is missing or stale. */
  fallbackPriceUsdPerToken: nullableNumber,
  fallbackDepthUsd: nullableNumber,
  proof: z.object({
    listSource: z.string(),
    listedAt: nullableIsoString,
    checkedAt: z.string(),
    fingerprint: z.string(),
  }),
  issuerDisclosure: stockIssuerDisclosureSchema,
})
export type StockVariantDto = z.infer<typeof stockVariantDtoSchema>

export const assetLinksSchema = z.object({
  yahoo: z.string().optional(),
  google: z.string().optional(),
  sec: z.string().optional(),
})

export const issuerCoverageSchema = z.object({
  issuer: issuerIdSchema,
  count: z.number().int().nonnegative(),
})

export const stockAssetSummaryDtoSchema = z.object({
  ticker: z.string().min(1),
  name: z.string().min(1),
  kind: assetKindSchema,
  isin: z.string().nullable(),
  logo: z.string(),
  links: assetLinksSchema,
  coverage: z.array(issuerCoverageSchema),
  variantCount: z.number().int().nonnegative(),
  executableVariantCount: z.number().int().nonnegative(),
  fairValueUsd: nullableNumber,
  fairValueAt: nullableIsoString,
  marketSession: marketSessionSchema.nullable(),
  change24hPct: nullableNumber,
  spark7d: z.array(z.number()),
  reasons: z.array(variantReasonSchema),
  updatedAt: z.string(),
})
export type StockAssetSummaryDto = z.infer<typeof stockAssetSummaryDtoSchema>

export const stockAssetDetailDtoSchema = stockAssetSummaryDtoSchema.extend({
  variants: z.array(stockVariantDtoSchema),
})
export type StockAssetDetailDto = z.infer<typeof stockAssetDetailDtoSchema>

export function stockAssetSummaryFromDetail(
  asset: StockAssetDetailDto
): StockAssetSummaryDto {
  return {
    ticker: asset.ticker,
    name: asset.name,
    kind: asset.kind,
    isin: asset.isin,
    logo: asset.logo,
    links: asset.links,
    coverage: asset.coverage,
    variantCount: asset.variantCount,
    executableVariantCount: asset.executableVariantCount,
    fairValueUsd: asset.fairValueUsd,
    fairValueAt: asset.fairValueAt,
    marketSession: asset.marketSession,
    change24hPct: asset.change24hPct,
    spark7d: asset.spark7d,
    reasons: asset.reasons,
    updatedAt: asset.updatedAt,
  }
}

export const stockSnapshotSourceSchema = z.enum([
  "chain",
  "price",
  "liquidity",
  "rwas",
  "stocks24h",
])
export type StockSnapshotSource = z.infer<typeof stockSnapshotSourceSchema>

export const stocksIndexResponseSchema = z.object({
  assets: z.array(stockAssetSummaryDtoSchema),
  degraded: z.array(stockSnapshotSourceSchema),
  updatedAt: z.string(),
})
export type StocksIndexResponse = z.infer<typeof stocksIndexResponseSchema>

export const stockDetailResponseSchema = z.object({
  asset: stockAssetDetailDtoSchema,
  degraded: z.array(stockSnapshotSourceSchema),
  updatedAt: z.string(),
})
export type StockDetailResponse = z.infer<typeof stockDetailResponseSchema>
