import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { AssetFacts } from "@/components/stocks/asset-facts"
import { AssetHeader } from "@/components/stocks/asset-header"
import { EveryTokenTable } from "@/components/stocks/every-token-table"
import { NotQuoted } from "@/components/stocks/not-quoted"
import { PriceChart } from "@/components/stocks/price-chart"
import { StockTradeCard } from "@/components/swap/stock-trade-card"
import type { StockAssetDetailDto } from "@/lib/stocks/dto"
import { assetByTicker } from "@/lib/stocks/registry"
import { readStockAssetSnapshot } from "@/lib/stocks/snapshot.server"

export const dynamic = "force-dynamic"

type StockPageProps = { params: Promise<{ ticker: string }> }

function normalizedTicker(value: string): string {
  return value.trim().toUpperCase()
}

function formatTime(iso: string | null): string {
  if (!iso) return "—"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function issuerRows(asset: StockAssetDetailDto) {
  const rows = new Map(
    asset.variants.map((variant) => [variant.issuer, variant.issuerDisclosure])
  )
  return [...rows.values()].sort((a, b) => a.short.localeCompare(b.short))
}

export async function generateMetadata(
  props: StockPageProps
): Promise<Metadata> {
  const { ticker } = await props.params
  const asset = assetByTicker(normalizedTicker(ticker))
  if (!asset) notFound()
  return {
    title: `${asset.ticker} tokenized stock`,
    description: `Fair value, issuer variants, market data, and Solana trading for tokenized ${asset.name} (${asset.ticker}).`,
  }
}

export default async function StockPage(props: StockPageProps) {
  const { ticker } = await props.params
  const normalized = normalizedTicker(ticker)
  if (!assetByTicker(normalized)) notFound()

  const snapshot = await readStockAssetSnapshot(normalized)
  if (!snapshot) notFound()

  const { asset, degraded, updatedAt } = snapshot
  const issuers = issuerRows(asset)

  return (
    <div className="space-y-6">
      <AssetHeader asset={asset} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <aside
          aria-label={`Trade ${asset.ticker}`}
          className="min-w-0 self-start lg:sticky lg:top-20 lg:col-start-2 lg:row-start-1 lg:max-h-[calc(100svh-6rem)] lg:overflow-y-auto"
        >
          {asset.executableVariantCount > 0 ? (
            <StockTradeCard key={asset.ticker} ticker={asset.ticker} />
          ) : (
            <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
              {asset.ticker} has no executable verified Solana token variant
              right now.
            </div>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            Market data updated {formatTime(updatedAt)}.
            {degraded.length > 0
              ? " Some sources are degraded; missing values stay —."
              : ""}
          </p>
        </aside>
        <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
          <PriceChart values={asset.spark7d} />
          <EveryTokenTable variants={asset.variants} />
          <NotQuoted variants={asset.variants} />
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="text-sm font-medium">
              Issuer terms and eligibility
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Cantle routes secondary-market swaps only. It does not issue or
              redeem tokenized stocks and does not determine whether you are
              eligible under an issuer&apos;s terms.
            </p>
            <ul className="mt-4 space-y-3">
              {issuers.map((issuer) => (
                <li
                  key={issuer.id}
                  className="border-t border-border/60 pt-3 first:border-t-0 first:pt-0"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <a
                      href={issuer.docs}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-md font-medium text-foreground underline-offset-4 outline-none hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {issuer.short} terms
                    </a>
                    <span className="text-xs text-muted-foreground">
                      checked {issuer.eligibility?.checkedAt ?? "—"}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {issuer.eligibility?.text ??
                      "Issuer eligibility has not been reviewed yet."}
                  </p>
                </li>
              ))}
            </ul>
          </section>
          <AssetFacts asset={asset} />
        </div>
      </div>
    </div>
  )
}
