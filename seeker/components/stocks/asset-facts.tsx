import { IconExternalLink } from "@tabler/icons-react"

import type { StockAssetDetailDto } from "@/lib/stocks/dto"

function LinkRow({ label, href }: { label: string; href?: string }) {
  if (!href) return null
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 rounded-md text-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
    >
      {label}
      <IconExternalLink aria-hidden className="size-3.5" />
    </a>
  )
}

export function AssetFacts({ asset }: { asset: StockAssetDetailDto }) {
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="text-sm font-medium">Asset facts</h2>
      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs tracking-wider text-muted-foreground uppercase">
            Ticker
          </dt>
          <dd className="mt-1 font-mono">{asset.ticker}</dd>
        </div>
        <div>
          <dt className="text-xs tracking-wider text-muted-foreground uppercase">
            Kind
          </dt>
          <dd className="mt-1 capitalize">{asset.kind}</dd>
        </div>
        <div>
          <dt className="text-xs tracking-wider text-muted-foreground uppercase">
            ISIN
          </dt>
          <dd className="mt-1 font-mono">{asset.isin ?? "—"}</dd>
        </div>
      </dl>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-border pt-3">
        <LinkRow label="Yahoo Finance" href={asset.links.yahoo} />
        <LinkRow label="Google Finance" href={asset.links.google} />
        <LinkRow label="SEC filing" href={asset.links.sec} />
        {!asset.links.yahoo && !asset.links.google && !asset.links.sec ? (
          <span className="text-sm text-muted-foreground">
            External links —
          </span>
        ) : null}
      </div>
    </section>
  )
}
