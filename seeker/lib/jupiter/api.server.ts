import "server-only"

// Fetch helpers for api.jup.ag (design §9.4). Sends `x-api-key:
// JUPITER_API_KEY` when it is set; unauthenticated calls can hit 429, so a
// 429, a 5xx or a network error is retried once after 1 s, then the call
// throws `JupiterApiError` and the caller reports its market degraded.
// Price v3 results are cached per mint, per instance, for 60 s (plan P7).
import { serverEnv } from "@/lib/env/server"
import type { RawVault } from "@/lib/jupiter/borrow"

export const JUPITER_API_BASE = "https://api.jup.ag"
const RETRY_DELAY_MS = 1_000
const REQUEST_TIMEOUT_MS = 10_000
export const PRICE_TTL_MS = 60_000
const PRICE_IDS_PER_CALL = 50

export class JupiterApiError extends Error {
  readonly status: number | null

  constructor(path: string, status: number | null) {
    super(`Jupiter API ${path} failed (${status ?? "network"})`)
    this.name = "JupiterApiError"
    this.status = status
  }
}

function retryable(status: number): boolean {
  return status === 429 || status >= 500
}

/** GET `JUPITER_API_BASE + path` as JSON, with one retry after 1 s. */
export async function jupiterGetJson<T>(path: string): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" }
  if (serverEnv.JUPITER_API_KEY)
    headers["x-api-key"] = serverEnv.JUPITER_API_KEY
  let lastStatus: number | null = null
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, RETRY_DELAY_MS))
    }
    try {
      const res = await fetch(`${JUPITER_API_BASE}${path}`, {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      if (res.ok) return (await res.json()) as T
      lastStatus = res.status
      if (!retryable(res.status)) break
    } catch {
      lastStatus = null
    }
  }
  throw new JupiterApiError(path, lastStatus)
}

/** Live vaults (`/lend/v1/borrow/vaults`). */
export function fetchBorrowVaults(): Promise<RawVault[]> {
  return jupiterGetJson<RawVault[]>("/lend/v1/borrow/vaults")
}

/** One Earn token as `/lend/v1/earn/tokens` returns it (the fields Cantle reads). */
export interface RawEarnToken {
  address: string
  assetAddress: string
  decimals: number
  totalAssets: string
  /** Nominal bps. */
  supplyRate: string
  rewardsRate: string
  totalRate: string
  asset?: { price?: string; decimals?: number }
  liquiditySupplyData?: { withdrawable?: string }
}

/** Earn tokens (`/lend/v1/earn/tokens`). */
export function fetchEarnTokens(): Promise<RawEarnToken[]> {
  return jupiterGetJson<RawEarnToken[]>("/lend/v1/earn/tokens")
}

const priceCache = new Map<string, { at: number; usd: number | null }>()

/**
 * USD price per whole token from price v3 (`/price/v3?ids=`), cached 60 s
 * per mint. A mint the API does not price maps to null. Display only.
 */
export async function fetchUsdPrices(
  mints: readonly string[]
): Promise<Map<string, number | null>> {
  const now = Date.now()
  const out = new Map<string, number | null>()
  const missing: string[] = []
  for (const mint of new Set(mints)) {
    const hit = priceCache.get(mint)
    if (hit && now - hit.at < PRICE_TTL_MS) out.set(mint, hit.usd)
    else missing.push(mint)
  }
  for (let i = 0; i < missing.length; i += PRICE_IDS_PER_CALL) {
    const ids = missing.slice(i, i + PRICE_IDS_PER_CALL)
    const body = await jupiterGetJson<
      Record<string, { usdPrice?: number } | null>
    >(`/price/v3?ids=${ids.join(",")}`)
    for (const mint of ids) {
      const usd = body[mint]?.usdPrice
      const value = typeof usd === "number" && Number.isFinite(usd) ? usd : null
      priceCache.set(mint, { at: now, usd: value })
      out.set(mint, value)
    }
  }
  return out
}

const liquidityCache = new Map<string, { at: number; usd: number | null }>()
const TOKEN_SEARCH_MINTS_PER_CALL = 100

/**
 * Total liquidity in USD per mint from the Jupiter Token API
 * (`/tokens/v2/search`), cached on the same cadence as price v3. Mint batches
 * are the API's documented maximum of 100 addresses; a missing row or a
 * non-finite liquidity value maps to null. Display/depth only — never a
 * substitute for a real swap quote.
 */
export async function fetchTokenLiquidity(
  mints: readonly string[]
): Promise<Map<string, number | null>> {
  const now = Date.now()
  const out = new Map<string, number | null>()
  const missing: string[] = []
  for (const mint of new Set(mints)) {
    const hit = liquidityCache.get(mint)
    if (hit && now - hit.at < PRICE_TTL_MS) out.set(mint, hit.usd)
    else missing.push(mint)
  }

  for (let i = 0; i < missing.length; i += TOKEN_SEARCH_MINTS_PER_CALL) {
    const ids = missing.slice(i, i + TOKEN_SEARCH_MINTS_PER_CALL)
    const rows = await jupiterGetJson<unknown>(
      `/tokens/v2/search?query=${ids.join(",")}`
    )
    if (!Array.isArray(rows))
      throw new JupiterApiError("/tokens/v2/search", null)
    const byMint = new Map<string, number | null>()
    for (const row of rows) {
      if (typeof row !== "object" || row === null) continue
      const id = (row as { id?: unknown }).id
      const liquidity = (row as { liquidity?: unknown }).liquidity
      if (typeof id !== "string") continue
      byMint.set(
        id,
        typeof liquidity === "number" && Number.isFinite(liquidity)
          ? liquidity
          : null
      )
    }
    for (const mint of ids) {
      const value = byMint.get(mint) ?? null
      liquidityCache.set(mint, { at: now, usd: value })
      out.set(mint, value)
    }
  }
  return out
}
