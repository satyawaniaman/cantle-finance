// Jupiter Data API (`datapi.jup.ag`) client. Plain fetch, zod-validated,
// paginated, cached per instance, and careful never to echo response bodies
// or credentials in errors.
import { z } from "zod"

import { serverEnv } from "@/lib/env/server"
import { createTtlCache } from "@/lib/markets/cache.server"

export const JUPITER_DATA_BASE = "https://datapi.jup.ag"
const REQUEST_TIMEOUT_MS = 8_000
const RETRY_DELAY_MS = 1_000
const RWAS_LIMIT = 200
const STOCKS_24H_LIMIT = 100
const RWAS_TTL_MS = 60_000
const STOCKS_24H_TTL_MS = 15_000

const nullableNumber = z.number().nullish()
const nullableString = z.string().nullish()

export const jupiterRwaVariantSchema = z.object({
  mint: z.string(),
  issuer: z.string(),
  price: nullableNumber,
  liquidity: nullableNumber,
  executionKind: nullableString,
  tradingStatus: nullableString,
  redemption: z
    .object({
      supported: z.boolean().nullish(),
      method: nullableString,
    })
    .nullish(),
})
export type JupiterRwaVariant = z.infer<typeof jupiterRwaVariantSchema>

export const jupiterRwaAssetSchema = z.object({
  symbol: z.string(),
  slug: nullableString,
  assetClass: nullableString,
  name: nullableString,
  type: nullableString,
  sector: nullableString,
  exchange: nullableString,
  icon: nullableString,
  price: nullableNumber,
  priceChange24h: nullableNumber,
  variants: z.array(jupiterRwaVariantSchema).nullish(),
  updatedAt: nullableString,
  sparkline: z.array(z.number()).nullish(),
})
export type JupiterRwaAsset = z.infer<typeof jupiterRwaAssetSchema>

export const marketSessionSchema = z.object({
  state: nullableString,
  exchange: nullableString,
  timezone: nullableString,
  asOf: nullableString,
  nextOpen: nullableString,
  nextClose: nullableString,
  updatedAt: nullableString,
})

export const jupiterRwaDetailSchema = jupiterRwaAssetSchema.extend({
  description: nullableString,
  marketSession: marketSessionSchema.nullish(),
})
export type JupiterRwaDetail = z.infer<typeof jupiterRwaDetailSchema>

export const jupiterRwasPageSchema = z.object({
  rwas: z.array(jupiterRwaAssetSchema),
  total: z.number(),
  next: z.number().nullable(),
})

export const scaledUiConfigSchema = z.object({
  multiplier: nullableNumber,
  newMultiplier: nullableNumber,
  newMultiplierEffectiveAt: nullableString,
  usdPricePrescaled: nullableNumber,
})
export type JupiterScaledUiConfig = z.infer<typeof scaledUiConfigSchema>

export const jupiterStock24hAssetSchema = z.object({
  id: z.string(),
  name: nullableString,
  symbol: nullableString,
  decimals: z.number().nullish(),
  tokenProgram: nullableString,
  isVerified: z.boolean().nullish(),
  tags: z.array(z.string()).nullish(),
  usdPrice: nullableNumber,
  liquidity: nullableNumber,
  updatedAt: nullableString,
  scaledUiConfig: scaledUiConfigSchema.nullish(),
  stockData: z
    .object({
      id: nullableString,
      price: nullableNumber,
      underlyingSymbol: nullableString,
      issuerTradingHours: nullableString,
      direction: nullableString,
      leverage: nullableNumber,
      updatedAt: nullableString,
    })
    .nullish(),
})
export type JupiterStock24hAsset = z.infer<typeof jupiterStock24hAssetSchema>

export const jupiterStocks24hPageSchema = z.object({
  assets: z.array(jupiterStock24hAssetSchema),
  total: z.number(),
  next: z.number().nullable(),
})

export class JupiterDataError extends Error {
  readonly status: number | null

  constructor(path: string, status: number | null) {
    super(`Jupiter Data API ${path} failed (${status ?? "network"})`)
    this.name = "JupiterDataError"
    this.status = status
  }
}

function retryable(status: number): boolean {
  return status === 429 || status >= 500
}

async function dataGetJson(path: string): Promise<unknown> {
  const headers: Record<string, string> = { accept: "application/json" }
  if (serverEnv.JUPITER_API_KEY) {
    headers["x-api-key"] = serverEnv.JUPITER_API_KEY
  }
  let lastStatus: number | null = null
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS))
    }
    try {
      const res = await fetch(`${JUPITER_DATA_BASE}${path}`, {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      if (res.ok) return await res.json()
      lastStatus = res.status
      if (!retryable(res.status)) break
    } catch {
      lastStatus = null
    }
  }
  throw new JupiterDataError(path, lastStatus)
}

function parseWith<T>(schema: z.ZodType<T>, path: string, body: unknown): T {
  const result = schema.safeParse(body)
  if (!result.success) throw new JupiterDataError(path, null)
  return result.data
}

export async function fetchRwasPage(
  limit = RWAS_LIMIT,
  offset = 0
): Promise<z.infer<typeof jupiterRwasPageSchema>> {
  const path = `/v1/rwas?limit=${Math.min(limit, RWAS_LIMIT)}&offset=${offset}`
  return parseWith(jupiterRwasPageSchema, path, await dataGetJson(path))
}

export async function fetchRwaAsset(ticker: string): Promise<JupiterRwaDetail> {
  const path = `/v1/rwas/${encodeURIComponent(ticker)}`
  return parseWith(jupiterRwaDetailSchema, path, await dataGetJson(path))
}

export async function fetchStocks24hPage(
  limit = STOCKS_24H_LIMIT,
  offset = 0
): Promise<z.infer<typeof jupiterStocks24hPageSchema>> {
  const path = `/v2/assets/stocks/24h?limit=${Math.min(limit, STOCKS_24H_LIMIT)}&offset=${offset}`
  return parseWith(jupiterStocks24hPageSchema, path, await dataGetJson(path))
}

async function loadAllRwas(): Promise<JupiterRwaAsset[]> {
  const rows: JupiterRwaAsset[] = []
  let offset = 0
  for (let page = 0; page < 20; page++) {
    const res = await fetchRwasPage(RWAS_LIMIT, offset)
    rows.push(...res.rwas)
    if (res.next == null) return rows
    offset = res.next
  }
  throw new JupiterDataError("/v1/rwas pagination", null)
}

async function loadAllStocks24h(): Promise<JupiterStock24hAsset[]> {
  const rows: JupiterStock24hAsset[] = []
  let offset = 0
  for (let page = 0; page < 40; page++) {
    const res = await fetchStocks24hPage(STOCKS_24H_LIMIT, offset)
    rows.push(...res.assets)
    if (res.next == null) return rows
    offset = res.next
  }
  throw new JupiterDataError("/v2/assets/stocks/24h pagination", null)
}

const rwasCache = createTtlCache<string, JupiterRwaAsset[]>(RWAS_TTL_MS)
const rwaDetailCache = createTtlCache<string, JupiterRwaDetail>(RWAS_TTL_MS)
const stocks24hCache = createTtlCache<string, JupiterStock24hAsset[]>(
  STOCKS_24H_TTL_MS
)

/** Full `/v1/rwas` catalog, cached for the upstream 60 s cache cadence. */
export function fetchRwaCatalog(): Promise<JupiterRwaAsset[]> {
  return rwasCache.get("all", loadAllRwas)
}

/** One `/v1/rwas/{ticker}` detail, cached per ticker for 60 s. */
export function fetchRwaDetail(ticker: string): Promise<JupiterRwaDetail> {
  const key = ticker.toLowerCase()
  return rwaDetailCache.get(key, () => fetchRwaAsset(ticker))
}

/** Full `/v2/assets/stocks/24h` sweep, cached for the upstream 15 s cadence. */
export function fetchStocks24h(): Promise<JupiterStock24hAsset[]> {
  return stocks24hCache.get("all", loadAllStocks24h)
}
