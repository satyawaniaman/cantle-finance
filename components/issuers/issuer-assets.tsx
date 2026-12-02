"use client"

import Link from "next/link"
import { useMemo, useState } from "react"

import { EmptyState } from "@/components/shell/empty-state"
import { Button } from "@/components/ui/button"
import { formatUsdCompact, formatUsdPrice } from "@/lib/format"
import { IconSearch } from "@tabler/icons-react"

export interface IssuerAssetRow {
  ticker: string
  name: string
  logo: string
  variantCount: number
  fairValueUsd: number | null
  depthUsd: number | null
  priced: boolean
}

export function IssuerAssets({ rows }: { rows: readonly IssuerAssetRow[] }) {
  const [pricedOnly, setPricedOnly] = useState(false)
  const visible = useMemo(
    () => rows.filter((row) => !pricedOnly || row.priced),
    [rows, pricedOnly]
  )
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <h2 className="text-sm font-medium">Assets</h2>
          <p className="text-xs text-muted-foreground">
            Sorted by deepest reported variant first; missing data stays —.
          </p>
        </div>
        <Button
          variant={pricedOnly ? "default" : "outline"}
          size="sm"
          aria-pressed={pricedOnly}
          onClick={() => setPricedOnly((v) => !v)}
        >
          Priced now
        </Button>
      </div>
      {visible.length === 0 ? (
        <EmptyState
          icon={IconSearch}
          title="No priced assets right now"
          hint="Turn off the filter to include assets whose market data is missing or stale."
          action={
            <Button variant="outline" onClick={() => setPricedOnly(false)}>
              Show all assets
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-sm">
            <caption className="sr-only">Assets issued by this issuer</caption>
            <thead>
              <tr className="text-xs text-muted-foreground">
                <th className="h-10 px-4 text-left font-normal">Asset</th>
                <th className="h-10 px-3 text-right font-normal">Variants</th>
                <th className="h-10 px-3 text-right font-normal">Depth</th>
                <th className="h-10 px-4 text-right font-normal">Fair value</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr key={row.ticker} className="border-t border-border/60">
                  <td className="px-4 py-3">
                    <Link
                      href={`/stocks/${encodeURIComponent(row.ticker)}`}
                      prefetch={false}
                      className="rounded-md font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {row.ticker}{" "}
                      <span className="font-normal text-muted-foreground">
                        {row.name}
                      </span>
                    </Link>
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums">
                    {row.variantCount}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums">
                    {row.depthUsd === null
                      ? "—"
                      : formatUsdCompact(row.depthUsd)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {row.fairValueUsd === null
                      ? "—"
                      : `$${formatUsdPrice(row.fairValueUsd)}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
