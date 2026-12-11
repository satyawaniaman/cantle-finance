import type { CgRwaAssetType, CgRwaListItem } from "@/lib/coingecko/upstream"

export interface RwaRegistryAsset {
  ticker: string
  name: string
  kind: "stock" | "etf" | "commodity" | "private"
}

export type RwaMatchMethod = "override" | "symbol" | "name" | "unmatched"

export interface RwaTickerMappingEntry {
  ticker: string
  rwaId: string | null
  matchMethod: RwaMatchMethod
}

export interface RwaTickerMappingResult {
  entries: RwaTickerMappingEntry[]
  byTicker: Record<string, string | null>
  unmatchedTickers: string[]
}

export const RWA_ID_OVERRIDES: Readonly<Record<string, string>> = {
  SHEIN: "shein-global",
  XIAO: "xiaomi",
}

const NAME_STOP_WORDS = new Set([
  "a",
  "adr",
  "ag",
  "an",
  "and",
  "class",
  "co",
  "com",
  "common",
  "company",
  "corp",
  "corporation",
  "depositary",
  "etf",
  "fund",
  "group",
  "holding",
  "holdings",
  "inc",
  "incorporated",
  "limited",
  "lp",
  "ltd",
  "nv",
  "of",
  "ordinary",
  "plc",
  "preferred",
  "s",
  "sa",
  "se",
  "series",
  "share",
  "shares",
  "stock",
  "the",
  "trust",
  "unit",
  "units",
])

function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .replace(/\bamerican depositary\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .split(/\s+/)
    .filter((part) => part !== "" && !NAME_STOP_WORDS.has(part))
    .join(" ")
}

function nameTokens(value: string): Set<string> {
  return new Set(normalizeName(value).split(/\s+/).filter(Boolean))
}

function nameSimilarity(left: string, right: string): number {
  const a = nameTokens(left)
  const b = nameTokens(right)
  if (a.size === 0 || b.size === 0) return 0
  let intersection = 0
  for (const token of a) if (b.has(token)) intersection += 1
  return intersection / Math.min(a.size, b.size)
}

function compatibleAssetType(
  kind: RwaRegistryAsset["kind"],
  rwaType: CgRwaAssetType
): boolean {
  if (kind === rwaType) return true
  if (kind === "commodity" && rwaType === "etf") return true
  if (kind === "private" && rwaType === "stock") return true
  return false
}

function bestCandidate(
  asset: RwaRegistryAsset,
  candidates: readonly CgRwaListItem[]
): CgRwaListItem | null {
  if (candidates.length === 0) return null
  const compatible = candidates.filter((candidate) =>
    compatibleAssetType(asset.kind, candidate.asset_type)
  )
  const pool = compatible.length > 0 ? compatible : candidates
  return (
    [...pool].sort((left, right) => {
      const score =
        nameSimilarity(asset.name, right.name) -
        nameSimilarity(asset.name, left.name)
      return score !== 0 ? score : left.id.localeCompare(right.id)
    })[0] ?? null
  )
}

function indexBySymbol(rows: readonly CgRwaListItem[]) {
  const out = new Map<string, CgRwaListItem[]>()
  for (const row of rows) {
    const key = row.symbol.toUpperCase()
    out.set(key, [...(out.get(key) ?? []), row])
  }
  return out
}

function indexByName(rows: readonly CgRwaListItem[]) {
  const out = new Map<string, CgRwaListItem[]>()
  for (const row of rows) {
    const key = normalizeName(row.name)
    if (key === "") continue
    out.set(key, [...(out.get(key) ?? []), row])
  }
  return out
}

export function mapTickersToRwaIds(
  assets: readonly RwaRegistryAsset[],
  rwaList: readonly CgRwaListItem[],
  overrides: Readonly<Record<string, string>> = RWA_ID_OVERRIDES
): RwaTickerMappingResult {
  const byId = new Map(rwaList.map((row) => [row.id, row]))
  const bySymbol = indexBySymbol(rwaList)
  const byName = indexByName(rwaList)

  const entries = assets.map((asset): RwaTickerMappingEntry => {
    const ticker = asset.ticker.toUpperCase()
    const overrideId = overrides[ticker]
    const overrideRow = overrideId ? byId.get(overrideId) : undefined
    if (overrideRow) {
      return { ticker, rwaId: overrideRow.id, matchMethod: "override" }
    }

    const symbolMatch = bestCandidate(
      asset,
      bySymbol.get(ticker.toUpperCase()) ?? []
    )
    if (symbolMatch) {
      return { ticker, rwaId: symbolMatch.id, matchMethod: "symbol" }
    }

    const normalized = normalizeName(asset.name)
    const nameCandidates = normalized ? (byName.get(normalized) ?? []) : []
    const compatible = nameCandidates.filter((candidate) =>
      compatibleAssetType(asset.kind, candidate.asset_type)
    )
    const namePool = compatible.length > 0 ? compatible : nameCandidates
    if (namePool.length === 1) {
      return { ticker, rwaId: namePool[0]!.id, matchMethod: "name" }
    }

    return { ticker, rwaId: null, matchMethod: "unmatched" }
  })

  return {
    entries,
    byTicker: Object.fromEntries(
      entries.map((entry) => [entry.ticker, entry.rwaId])
    ),
    unmatchedTickers: entries
      .filter((entry) => entry.rwaId === null)
      .map((entry) => entry.ticker),
  }
}
