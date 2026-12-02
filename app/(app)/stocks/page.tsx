import type { Metadata } from "next"

import { PageHeader } from "@/components/shell/page-header"
import {
  StocksTable,
  type StocksCatalogMeta,
} from "@/components/stocks/stocks-table"
import { VARIANTS } from "@/lib/stocks/registry"
import type { ChainId } from "@/lib/stocks/types"

export const metadata: Metadata = {
  title: "Stocks",
  description:
    "Browse tokenized stocks as real assets, compare issuer variants, and see fair value before trading on Solana.",
}

function catalogMeta(): StocksCatalogMeta {
  const chainSets = new Map<string, Set<ChainId>>()
  const tickersByMint: Record<string, string[]> = {}
  for (const variant of VARIANTS) {
    const chains = chainSets.get(variant.ticker) ?? new Set<ChainId>()
    chains.add(variant.chain)
    chainSets.set(variant.ticker, chains)
    const tickers = tickersByMint[variant.address] ?? []
    if (!tickers.includes(variant.ticker)) tickers.push(variant.ticker)
    tickersByMint[variant.address] = tickers
  }
  const chainsByTicker = Object.fromEntries(
    [...chainSets.entries()].map(([ticker, chains]) => [
      ticker,
      [...chains].sort(),
    ])
  )
  return {
    chainsByTicker,
    tickersByMint,
    registryCheckedAt: VARIANTS[0]?.proof.checkedAt ?? "",
  }
}

export default function StocksPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Stocks"
        subtitle="Real assets first, with every verified token variant visible before you trade."
      />
      <StocksTable catalogMeta={catalogMeta()} />
    </div>
  )
}
