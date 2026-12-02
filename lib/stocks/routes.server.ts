// Route comparison for one real asset across every executable registry
// variant. The module is dependency-injected so the ranking and failure
// semantics are plain `bun test`able; the API route supplies the live Metis
// quote function and chain multiplier reader.
import { z } from "zod"

import { atomicString, base58Address } from "@/lib/markets/dto"
import { executableVariants, assetByTicker } from "@/lib/stocks/registry"
import { atomicToShares, rankBySharesOut } from "@/lib/stocks/shares"
import { feeAtomicForBps } from "@/lib/swap/rfq"
import type { TokenVariant } from "@/lib/stocks/types"

export const stockRoutesQuerySchema = z.object({
  ticker: z.string().trim().min(1).max(32),
  mint: base58Address,
  amount: atomicString.refine((value) => BigInt(value) > 0n),
  direction: z.enum(["buy", "sell"]).default("buy"),
  slippageBps: z.coerce.number().int().min(1).max(300),
})
export type StockRoutesQuery = z.infer<typeof stockRoutesQuerySchema>

export const stockRouteRowSchema = z.object({
  variantId: z.string(),
  ticker: z.string(),
  issuer: z.string(),
  mint: base58Address,
  symbol: z.string(),
  decimals: z.number().int(),
  status: z.enum(["ok", "no_route"]),
  best: z.boolean(),
  outAmountAtomic: atomicString.nullable(),
  sharesOutScaled: z.string().regex(/^\d+$/).nullable(),
  priceImpactPct: z.number().nullable(),
  routeLabel: z.string().nullable(),
  platformFee: z
    .object({
      bps: z.number(),
      amountAtomic: atomicString,
      mint: base58Address,
    })
    .nullable(),
  venueFee: z
    .object({
      bps: z.number(),
      amountAtomic: atomicString,
      mint: base58Address,
    })
    .nullable(),
  quotedAt: z.string().nullable(),
  reasons: z.array(z.string()),
})
export type StockRouteRowDto = z.infer<typeof stockRouteRowSchema>

export const stockRoutesResponseSchema = z.object({
  ticker: z.string(),
  direction: z.enum(["buy", "sell"]),
  mint: base58Address,
  amountAtomic: atomicString,
  routes: z.array(stockRouteRowSchema),
  updatedAt: z.string(),
})
export type StockRoutesResponse = z.infer<typeof stockRoutesResponseSchema>

export interface RouteQuoteInput {
  inputMint: string
  outputMint: string
  amountAtomic: bigint
  slippageBps: number
  platformFeeBps: number
  maxAccounts?: number
  executionKind?: "pool" | "rfq"
}

/** The small structural subset shared by Metis `/quote` and Swap V2 `/order`. */
export interface RouteComparisonQuote {
  inAmount?: string
  outAmount: string
  priceImpactPct?: string | number
  priceImpact?: number
  routePlan?: readonly {
    swapInfo: { label?: string | undefined }
  }[]
  feeBps?: number | null
  feeMint?: string | null
}

export interface RouteMintState {
  multiplierScaled: bigint
  usable: boolean
  paused: boolean
}

export interface StockRouteDeps {
  quote(input: RouteQuoteInput): Promise<RouteComparisonQuote>
  executionKind?(variant: TokenVariant): Promise<"pool" | "rfq" | null>
  readShareStates(
    mints: readonly string[]
  ): Promise<{ byMint: ReadonlyMap<string, RouteMintState> }>
  now?: () => number
}

interface RowWork {
  variant: TokenVariant
  executionKind: "pool" | "rfq"
  status: "ok" | "no_route"
  outAmount: bigint | null
  sharesOut: bigint | null
  priceImpactPct: number | null
  routeLabel: string | null
  quotedAt: string | null
  venueFee: { bps: number; amountAtomic: string; mint: string } | null
  reasons: string[]
}

const QUOTE_TIMEOUT_MS = 8_000
const QUOTE_CONCURRENCY = 4

function numberOrNull(
  value: string | number | null | undefined
): number | null {
  const n = typeof value === "number" ? value : Number(value)
  return Number.isFinite(n) ? n : null
}

async function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error("quote timeout")),
          QUOTE_TIMEOUT_MS
        )
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function mapLimited<T, U>(
  rows: readonly T[],
  limit: number,
  fn: (row: T) => Promise<U>
): Promise<U[]> {
  const out = new Array<U>(rows.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, rows.length) }, async () => {
      while (next < rows.length) {
        const index = next++
        out[index] = await fn(rows[index]!)
      }
    })
  )
  return out
}

function comparisonRouteLabel(quote: RouteComparisonQuote): string {
  const labels = [
    ...new Set(
      (quote.routePlan ?? [])
        .map((step) => step.swapInfo.label)
        .filter((label): label is string => !!label)
    ),
  ]
  return labels.length > 0 ? labels.join(" → ") : "Jupiter"
}

function comparisonPriceImpact(quote: RouteComparisonQuote): number {
  if (
    typeof quote.priceImpact === "number" &&
    Number.isFinite(quote.priceImpact)
  )
    return quote.priceImpact
  return (numberOrNull(quote.priceImpactPct) ?? 0) * 100
}

function comparisonVenueFee(
  quote: RouteComparisonQuote,
  direction: "buy" | "sell",
  inputAtomic: bigint
): { bps: number; amountAtomic: string; mint: string } | null {
  const bps = quote.feeBps ?? 0
  const mint = quote.feeMint ?? null
  if (!mint || bps <= 0) return null
  const base = direction === "buy" ? inputAtomic : BigInt(quote.outAmount)
  return {
    bps,
    amountAtomic: feeAtomicForBps(base, bps).toString(),
    mint,
  }
}

function feeAmount(
  direction: "buy" | "sell",
  inputAtomic: bigint,
  outAtomic: bigint | null,
  bps: number
): bigint {
  if (bps <= 0) return 0n
  const base = direction === "buy" ? inputAtomic : (outAtomic ?? 0n)
  return (base * BigInt(bps)) / 10_000n
}

function workToDto(
  work: RowWork,
  direction: "buy" | "sell",
  inputAtomic: bigint,
  feeBps: number,
  feeMint: string,
  best: boolean
): StockRouteRowDto {
  const fee = feeAmount(direction, inputAtomic, work.outAmount, feeBps)
  return {
    variantId: work.variant.id,
    ticker: work.variant.ticker,
    issuer: work.variant.issuer,
    mint: work.variant.address,
    symbol: work.variant.symbol,
    decimals: work.variant.decimals,
    status: work.status,
    best,
    outAmountAtomic: work.outAmount?.toString() ?? null,
    sharesOutScaled: work.sharesOut?.toString() ?? null,
    priceImpactPct: work.priceImpactPct,
    routeLabel: work.routeLabel,
    platformFee:
      work.status === "ok" && work.executionKind === "pool" && feeBps > 0
        ? { bps: feeBps, amountAtomic: fee.toString(), mint: feeMint }
        : null,
    venueFee: work.venueFee,
    quotedAt: work.quotedAt,
    reasons: work.reasons,
  }
}

/** Ranks successful buy rows by real shares (not raw tokens) and sell rows by
 * cash out. Only the first successful row is labelled best; failures stay at
 * the end in variant order. */
export function rankStockRouteRows(
  rows: readonly RowWork[],
  direction: "buy" | "sell"
): { rows: RowWork[]; bestIndex: number | null } {
  const indexed = rows.map((row, index) => ({ row, index }))
  const successes = indexed.filter(({ row }) => row.status === "ok")
  const failures = indexed.filter(({ row }) => row.status !== "ok")
  const sortedSuccesses =
    direction === "buy"
      ? rankBySharesOut(
          successes.map((entry) => ({
            ...entry,
            sharesOut: entry.row.sharesOut ?? 0n,
          }))
        )
      : [...successes].sort((a, b) => {
          const av = a.row.outAmount ?? 0n
          const bv = b.row.outAmount ?? 0n
          if (av === bv) return a.index - b.index
          return av > bv ? -1 : 1
        })
  const ordered = [
    ...sortedSuccesses.map((entry) => ("row" in entry ? entry.row : null)),
  ].filter((row): row is RowWork => row !== null)
  const bestOriginalIndex =
    sortedSuccesses.length > 0 ? sortedSuccesses[0]!.index : null
  return {
    rows: [...ordered, ...failures.map(({ row }) => row)],
    bestIndex: bestOriginalIndex,
  }
}

/** Quotes every executable variant of one asset, at most four in parallel. */
export async function compareStockRoutes(args: {
  ticker: string
  cashMint: string
  amountAtomic: bigint
  direction: "buy" | "sell"
  slippageBps: number
  platformFeeBps: number
  deps: StockRouteDeps
}): Promise<StockRouteRowDto[]> {
  const asset = assetByTicker(args.ticker)
  if (!asset) return []
  const variants = executableVariants().filter(
    (variant) => variant.ticker === asset.ticker
  )
  const shareStates = await args.deps.readShareStates(
    variants.map((variant) => variant.address)
  )
  const now = args.deps.now ?? Date.now

  const rows = await mapLimited(
    variants,
    QUOTE_CONCURRENCY,
    async (variant) => {
      const state = shareStates.byMint.get(variant.address)
      const executionKind =
        (await args.deps.executionKind?.(variant)) ??
        (variant.issuer === "ondo" ? "rfq" : "pool")
      const base: RowWork = {
        variant,
        executionKind,
        status: "no_route",
        outAmount: null,
        sharesOut: null,
        priceImpactPct: null,
        routeLabel: null,
        quotedAt: null,
        venueFee: null,
        reasons: [],
      }
      if (!state?.usable || state.paused) {
        if (state?.paused) base.reasons.push("paused")
        else base.reasons.push("missing_data")
        return base
      }
      try {
        const quote = await withTimeout(
          args.deps.quote({
            inputMint:
              args.direction === "buy" ? args.cashMint : variant.address,
            outputMint:
              args.direction === "buy" ? variant.address : args.cashMint,
            amountAtomic: args.amountAtomic,
            slippageBps: args.slippageBps,
            platformFeeBps: args.platformFeeBps,
            executionKind,
          })
        )
        const outAmount = BigInt(quote.outAmount)
        return {
          ...base,
          status: "ok" as const,
          outAmount,
          sharesOut:
            args.direction === "buy"
              ? atomicToShares(
                  outAmount,
                  variant.decimals,
                  state.multiplierScaled
                )
              : null,
          priceImpactPct: comparisonPriceImpact(quote),
          routeLabel: comparisonRouteLabel(quote),
          venueFee:
            executionKind === "rfq"
              ? comparisonVenueFee(quote, args.direction, args.amountAtomic)
              : null,
          quotedAt: new Date(now()).toISOString(),
        }
      } catch {
        return { ...base, reasons: ["no_route"] }
      }
    }
  )

  const ranked = rankStockRouteRows(rows, args.direction)
  return ranked.rows.map((row) => {
    const originalIndex = rows.indexOf(row)
    return workToDto(
      row,
      args.direction,
      args.amountAtomic,
      args.platformFeeBps,
      args.cashMint,
      originalIndex === ranked.bestIndex
    )
  })
}
