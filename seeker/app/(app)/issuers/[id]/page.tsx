import type { Metadata } from "next"
import { notFound } from "next/navigation"

import {
  IssuerAssets,
  type IssuerAssetRow,
} from "@/components/issuers/issuer-assets"
import { IssuerFacts } from "@/components/issuers/issuer-facts"
import { PageHeader } from "@/components/shell/page-header"
import { issuerById } from "@/lib/stocks/issuers"
import { readStockSnapshots } from "@/lib/stocks/snapshot.server"
import type { IssuerId } from "@/lib/stocks/types"

export const dynamic = "force-dynamic"

type IssuerPageProps = { params: Promise<{ id: string }> }

export async function generateMetadata(
  props: IssuerPageProps
): Promise<Metadata> {
  const { id } = await props.params
  const issuer = issuerById(id as IssuerId)
  return { title: issuer ? `${issuer.short} issuer` : "Issuer" }
}

function depthCompare(a: IssuerAssetRow, b: IssuerAssetRow): number {
  if (a.depthUsd === null && b.depthUsd === null)
    return a.ticker.localeCompare(b.ticker)
  if (a.depthUsd === null) return 1
  if (b.depthUsd === null) return -1
  return b.depthUsd - a.depthUsd
}

export default async function IssuerPage(props: IssuerPageProps) {
  const { id } = await props.params
  const issuer = issuerById(id as IssuerId)
  if (!issuer) notFound()

  const snapshots = await readStockSnapshots()
  const rows: IssuerAssetRow[] = snapshots.assets
    .map((asset) => {
      const owned = asset.variants.filter(
        (variant) => variant.issuer === issuer.id
      )
      if (owned.length === 0) return null
      const depths = owned
        .map((variant) => variant.depthUsd)
        .filter((v): v is number => v !== null)
      return {
        ticker: asset.ticker,
        name: asset.name,
        logo: asset.logo,
        variantCount: owned.length,
        fairValueUsd: asset.fairValueUsd,
        depthUsd: depths.length ? Math.max(...depths) : null,
        priced: owned.some((variant) => variant.pricePerRealShareUsd !== null),
      }
    })
    .filter((row): row is IssuerAssetRow => row !== null)
    .sort(depthCompare)

  const tokenCount = rows.reduce((sum, row) => sum + row.variantCount, 0)
  const pricedCount = rows.filter((row) => row.priced).length

  return (
    <div className="space-y-6">
      <PageHeader
        title={issuer.name}
        subtitle={`${issuer.legalEntity || issuer.short} · ${issuer.chains.join(", ")}`}
        meta={`${rows.length} assets · ${tokenCount} tokens · ${pricedCount} priced now · official list checked ${issuer.facts[0]?.checkedAt ?? "—"}`}
        actions={
          <a
            href={issuer.docs || issuer.site}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-md text-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            Issuer terms
          </a>
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <IssuerAssets rows={rows} />
        <IssuerFacts issuer={issuer} />
      </div>
    </div>
  )
}
