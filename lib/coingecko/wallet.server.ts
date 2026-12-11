import "server-only"

import { cgFetch } from "@/lib/coingecko/client"
import type { CgWalletResponse } from "@/lib/coingecko/types"
import type {
  CgMultiTokenDataResponse,
  CgWalletBalancesResponse,
  CgWalletPnlResponse,
} from "@/lib/coingecko/upstream"
import {
  chunks,
  mapLimited,
  numberOrNull,
  solanaAddressFromResourceId,
  stringOrNull,
} from "@/lib/coingecko/utils"

const WALLET_BALANCES_REVALIDATE_SECONDS = 30
const WALLET_PNL_REVALIDATE_SECONDS = 60
const TOKEN_METADATA_REVALIDATE_SECONDS = 3600
const TOKEN_METADATA_CHUNK_SIZE = 50
const WALLET_BALANCES_PER_PAGE = 100
const WALLET_BALANCES_MAX_PAGES = 10
const WALLET_PNL_PER_PAGE = 300
const WALLET_PNL_MAX_PAGES = 5
const WALLET_PAGE_CONCURRENCY = 5

async function fetchTokenImageUrls(
  mints: readonly string[]
): Promise<Map<string, string>> {
  const unique = [...new Set(mints)].sort()
  const out = new Map<string, string>()
  if (unique.length === 0) return out
  try {
    const responses = await Promise.allSettled(
      chunks(unique, TOKEN_METADATA_CHUNK_SIZE).map((mintChunk) =>
        cgFetch<CgMultiTokenDataResponse>(
          `/onchain/networks/solana/tokens/multi/${mintChunk.join(",")}`,
          {},
          { revalidate: TOKEN_METADATA_REVALIDATE_SECONDS }
        )
      )
    )
    for (const resource of responses.flatMap((response) =>
      response.status === "fulfilled" ? (response.value.data ?? []) : []
    )) {
      const address =
        stringOrNull(resource.attributes?.address) ??
        solanaAddressFromResourceId(resource.id)
      const imageUrl = stringOrNull(resource.attributes?.image_url)
      if (address && imageUrl) out.set(address, imageUrl)
    }
  } catch {
    return out
  }
  return out
}

function pageNumbers(pageCount: number): number[] {
  return Array.from({ length: Math.max(0, pageCount - 1) }, (_, i) => i + 2)
}

async function fetchWalletBalances(address: string): Promise<{
  responses: CgWalletBalancesResponse[]
  truncated: boolean
}> {
  const params = {
    networks: "solana",
    per_page: WALLET_BALANCES_PER_PAGE,
    sort: "value_usd_desc",
  }
  const first = await cgFetch<CgWalletBalancesResponse>(
    `/onchain/wallets/${encodeURIComponent(address)}/balances`,
    { ...params, page: 1 },
    { revalidate: WALLET_BALANCES_REVALIDATE_SECONDS }
  )
  const firstRows = first.data?.attributes?.balances ?? []
  const total =
    numberOrNull(first.data?.attributes?.total_holdings) ?? firstRows.length
  const pageCount = Math.min(
    Math.max(1, Math.ceil(total / WALLET_BALANCES_PER_PAGE)),
    WALLET_BALANCES_MAX_PAGES
  )
  const rest = await mapLimited(
    pageNumbers(pageCount),
    WALLET_PAGE_CONCURRENCY,
    (page) =>
      cgFetch<CgWalletBalancesResponse>(
        `/onchain/wallets/${encodeURIComponent(address)}/balances`,
        { ...params, page },
        { revalidate: WALLET_BALANCES_REVALIDATE_SECONDS }
      )
  )
  return {
    responses: [first, ...rest],
    truncated: total > pageCount * WALLET_BALANCES_PER_PAGE,
  }
}

async function fetchWalletPnl(address: string): Promise<{
  responses: CgWalletPnlResponse[]
  truncated: boolean
}> {
  const params = {
    networks: "solana",
    per_page: WALLET_PNL_PER_PAGE,
    sort: "realized_pnl_usd_desc",
  }
  const first = await cgFetch<CgWalletPnlResponse>(
    `/onchain/wallets/${encodeURIComponent(address)}/pnl`,
    { ...params, page: 1 },
    { revalidate: WALLET_PNL_REVALIDATE_SECONDS }
  )
  const firstRows = first.data?.attributes?.token_stats ?? []
  const total =
    numberOrNull(first.data?.attributes?.total_tokens) ?? firstRows.length
  const pageCount = Math.min(
    Math.max(1, Math.ceil(total / WALLET_PNL_PER_PAGE)),
    WALLET_PNL_MAX_PAGES
  )
  const rest = await mapLimited(
    pageNumbers(pageCount),
    WALLET_PAGE_CONCURRENCY,
    (page) =>
      cgFetch<CgWalletPnlResponse>(
        `/onchain/wallets/${encodeURIComponent(address)}/pnl`,
        { ...params, page },
        { revalidate: WALLET_PNL_REVALIDATE_SECONDS }
      )
  )
  return {
    responses: [first, ...rest],
    truncated: total > pageCount * WALLET_PNL_PER_PAGE,
  }
}

function uniqueTokenRows<T extends { network?: string; address?: string }>(
  rows: readonly T[]
): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  for (const row of rows) {
    const key = `${row.network ?? ""}:${row.address ?? ""}`
    if (row.address && seen.has(key)) continue
    if (row.address) seen.add(key)
    out.push(row)
  }
  return out
}

export async function buildCgWallet(
  address: string
): Promise<CgWalletResponse> {
  const [balancesResult, pnlResult] = await Promise.all([
    fetchWalletBalances(address),
    fetchWalletPnl(address),
  ])

  const balanceAttributes = balancesResult.responses[0]?.data?.attributes
  const pnlAttributes = pnlResult.responses[0]?.data?.attributes
  const balanceRows = uniqueTokenRows(
    balancesResult.responses.flatMap(
      (response) => response.data?.attributes?.balances ?? []
    )
  )
  const pnlRows = uniqueTokenRows(
    pnlResult.responses.flatMap(
      (response) => response.data?.attributes?.token_stats ?? []
    )
  )
  const mints = [...balanceRows, ...pnlRows]
    .map((row) => row.address)
    .filter((mint): mint is string => typeof mint === "string" && mint !== "")
  const imageUrls = await fetchTokenImageUrls(mints)
  const solanaNetwork = balanceAttributes?.networks?.find(
    (row) => row.network === "solana"
  )

  return {
    address,
    network: "solana",
    totalValueUsd: numberOrNull(balanceAttributes?.total_value_usd),
    totalHoldings:
      numberOrNull(balanceAttributes?.total_holdings) ?? balanceRows.length,
    balancesLastUpdatedAt: stringOrNull(solanaNetwork?.last_updated_at),
    balancesTruncated: balancesResult.truncated,
    balances: balanceRows.flatMap((row) => {
      if (!row.address) return []
      return [
        {
          mint: row.address,
          tokenType: row.token_type ?? "token",
          name: stringOrNull(row.name),
          symbol: stringOrNull(row.symbol),
          decimals:
            typeof row.decimals === "number" && Number.isFinite(row.decimals)
              ? row.decimals
              : null,
          coingeckoCoinId: stringOrNull(row.coingecko_coin_id),
          imageUrl: imageUrls.get(row.address) ?? null,
          balanceRaw: row.balance_raw ?? "0",
          balance: row.balance ?? null,
          priceUsd: numberOrNull(row.price_usd),
          valueUsd: numberOrNull(row.value_usd),
          change24hPct: numberOrNull(row.h24_price_change_percentage),
          liquidityUsd: numberOrNull(row.total_reserve_in_usd),
        },
      ]
    }),
    pnl: {
      totalRealizedPnlUsd: numberOrNull(pnlAttributes?.total_realized_pnl_usd),
      totalUnrealizedPnlUsd: numberOrNull(
        pnlAttributes?.total_unrealized_pnl_usd
      ),
      totalTokens: numberOrNull(pnlAttributes?.total_tokens) ?? pnlRows.length,
      truncated: pnlResult.truncated,
      tokens: pnlRows.flatMap((row) => {
        if (!row.address) return []
        return [
          {
            mint: row.address,
            name: stringOrNull(row.name),
            symbol: stringOrNull(row.symbol),
            decimals:
              typeof row.decimals === "number" && Number.isFinite(row.decimals)
                ? row.decimals
                : null,
            imageUrl: imageUrls.get(row.address) ?? null,
            realizedPnlUsd: numberOrNull(row.realized_pnl_usd),
            unrealizedPnlUsd: numberOrNull(row.unrealized_pnl_usd),
            averageBuyPriceUsd: numberOrNull(row.average_buy_price_usd),
            averageSellPriceUsd: numberOrNull(row.average_sell_price_usd),
            totalBuyCount: numberOrNull(row.total_buy_count) ?? 0,
            totalSellCount: numberOrNull(row.total_sell_count) ?? 0,
            totalBuyTokenAmount: numberOrNull(row.total_buy_token_amount),
            totalSellTokenAmount: numberOrNull(row.total_sell_token_amount),
            totalBuyUsd: numberOrNull(row.total_buy_usd),
            totalSellUsd: numberOrNull(row.total_sell_usd),
          },
        ]
      }),
    },
    updatedAt: new Date().toISOString(),
  }
}
