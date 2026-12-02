"use client"

import { IconCheck, IconCopy, IconExternalLink } from "@tabler/icons-react"
import { useState } from "react"

import { variantReasonText } from "@/components/stocks/not-quoted"
import { Button } from "@/components/ui/button"
import { formatUsdCompact, formatUsdPrice } from "@/lib/format"
import type { StockVariantDto } from "@/lib/stocks/dto"
import { cn } from "@/lib/utils"

function truncate(address: string): string {
  return `${address.slice(0, 4)}…${address.slice(-4)}`
}

function explorerUrl(
  chain: StockVariantDto["chain"],
  address: string
): string | null {
  if (chain === "solana") return `https://solscan.io/token/${address}`
  if (chain === "ethereum") return `https://etherscan.io/token/${address}`
  if (chain === "base") return `https://basescan.org/token/${address}`
  if (chain === "bnb") return `https://bscscan.com/token/${address}`
  return null
}

function premiumText(bps: number | null): string {
  if (bps === null || !Number.isFinite(bps)) return "—"
  const pct = bps / 100
  const sign = pct > 0 ? "+" : ""
  return `${sign}${pct.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`
}

export function EveryTokenTable({
  variants,
}: {
  variants: readonly StockVariantDto[]
}) {
  const [copied, setCopied] = useState<string | null>(null)

  async function copy(address: string) {
    try {
      await navigator.clipboard.writeText(address)
      setCopied(address)
      setTimeout(
        () => setCopied((current) => (current === address ? null : current)),
        1500
      )
    } catch {
      // Clipboard can be unavailable in insecure contexts; the mint remains visible.
    }
  }

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-4 py-3">
        <h2 className="text-sm font-medium">Every token</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Per-real-share prices use live multipliers; missing or stale rows stay
          —.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse text-sm sm:table-fixed">
          <caption className="sr-only">
            Every token variant for this real asset
          </caption>
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th className="h-10 px-4 text-left font-normal">Token</th>
              <th className="h-10 px-3 text-left font-normal">Chain</th>
              <th className="h-10 px-3 text-right font-normal">
                Per real share
              </th>
              <th className="h-10 px-3 text-right font-normal">
                Vs fair value
              </th>
              <th className="h-10 px-3 text-right font-normal">Depth</th>
              <th className="h-10 px-4 text-right font-normal">
                Mint / contract
              </th>
            </tr>
          </thead>
          <tbody>
            {variants.map((variant) => {
              const explorer = explorerUrl(variant.chain, variant.address)
              const nonSolana = variant.chain !== "solana"
              return (
                <tr
                  key={variant.variantId}
                  className="border-t border-border/60"
                >
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1">
                      <span className="font-medium">{variant.symbol}</span>
                      <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        {variant.issuerDisclosure.short}
                        {nonSolana ? (
                          <span className="rounded-sm bg-secondary px-1.5 py-0.5 text-[0.65rem] uppercase">
                            Solana only for now
                          </span>
                        ) : null}
                        {!variant.executable && !nonSolana ? (
                          <span className="rounded-sm bg-secondary px-1.5 py-0.5 text-[0.65rem] uppercase">
                            Not executable
                          </span>
                        ) : null}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-3 capitalize">{variant.chain}</td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums">
                    {variant.pricePerRealShareUsd === null ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      `$${formatUsdPrice(variant.pricePerRealShareUsd)}`
                    )}
                  </td>
                  <td
                    className={cn(
                      "px-3 py-3 text-right font-mono tabular-nums",
                      variant.premiumBps !== null &&
                        (variant.premiumBps >= 0
                          ? "text-success"
                          : "text-destructive")
                    )}
                  >
                    {premiumText(variant.premiumBps)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums">
                    {variant.depthUsd === null ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      formatUsdCompact(variant.depthUsd)
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <span
                        className="font-mono text-xs text-muted-foreground"
                        title={variant.address}
                      >
                        {truncate(variant.address)}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Copy ${variant.symbol} address`}
                        onClick={() => void copy(variant.address)}
                      >
                        {copied === variant.address ? (
                          <IconCheck aria-hidden />
                        ) : (
                          <IconCopy aria-hidden />
                        )}
                      </Button>
                      {explorer ? (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          render={
                            <a
                              href={explorer}
                              target="_blank"
                              rel="noopener noreferrer"
                            />
                          }
                          aria-label={`Open ${variant.symbol} on explorer`}
                        >
                          <IconExternalLink aria-hidden />
                        </Button>
                      ) : (
                        <span className="px-1 text-muted-foreground">—</span>
                      )}
                    </div>
                    {variant.reasons.length > 0 ? (
                      <p className="mt-1 text-right text-xs text-muted-foreground">
                        {variant.reasons.map(variantReasonText).join(" ")}
                      </p>
                    ) : null}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
