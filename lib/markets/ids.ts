// Market ids and asset ids (`${marketId}:${ref}`). Pure.
import type { MarketId } from "@/lib/markets/types"

export const MARKET_IDS = [
  "kamino-xstocks",
  "kamino-main",
  "jupiter-lend",
] as const satisfies readonly MarketId[]

const MARKET_ID_SET: ReadonlySet<string> = new Set<string>(MARKET_IDS)

export function isMarketId(value: unknown): value is MarketId {
  return typeof value === "string" && MARKET_ID_SET.has(value)
}

/** `${marketId}:${ref}`: ref is a Kamino reserve, a Jupiter vault id, or a jlToken mint. */
export function assetId(marketId: MarketId, ref: string): string {
  return `${marketId}:${ref}`
}

/** The market and ref of an asset id, or null when it is not well formed. */
export function parseAssetId(
  id: string
): { marketId: MarketId; ref: string } | null {
  const colon = id.indexOf(":")
  if (colon <= 0) return null
  const marketId = id.slice(0, colon)
  const ref = id.slice(colon + 1)
  if (!isMarketId(marketId) || ref === "" || ref.includes(":")) return null
  return { marketId, ref }
}
