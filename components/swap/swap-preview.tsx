"use client"

import { Skeleton } from "@/components/ui/skeleton"
import { atomicToNumber } from "@/lib/borrow/limit"
import { formatPercent, formatTokenAmount } from "@/lib/format"
import type { FeeLineDto } from "@/lib/markets/dto"
import type { SwapQuoteDto } from "@/lib/swap/schema"
import { swapTokenByMint, type SwapToken } from "@/lib/swap/tokens"

// Swap preview lines (design §13.3): rate, minimum received, price impact
// (warned above 1%), route, then each fee on its own line. Before review the
// Cantle fee comes from the quote; after review the server's lines replace
// it and add the network fee.

function Row({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-mono tabular-nums">{children}</dd>
    </div>
  )
}

const SKELETON_LABELS = [
  "Rate",
  "Minimum received",
  "Price impact",
  "Route",
  "Cantle swap fee",
] as const

/** The preview's frame and labels while a quote loads; values are blocks. */
export function SwapPreviewSkeleton() {
  return (
    <div
      aria-busy="true"
      className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm"
    >
      <dl className="divide-y divide-border">
        {SKELETON_LABELS.map((label) => (
          <div
            key={label}
            className="flex items-center justify-between gap-3 py-1.5"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="flex h-5 items-center">
              <Skeleton className="h-3 w-20" />
            </dd>
          </div>
        ))}
      </dl>
      <p className="pt-2 text-xs text-muted-foreground">
        Fetching a quote from Jupiter…
      </p>
    </div>
  )
}

export function SwapPreview({
  quote,
  lines,
  input,
  output,
  refreshIn,
}: {
  quote: SwapQuoteDto
  /** Server lines after review; null before. */
  lines: FeeLineDto[] | null
  input: SwapToken
  output: SwapToken
  /** Seconds until the quote refreshes; only shown before review. */
  refreshIn: number
}) {
  const inAmount = atomicToNumber(BigInt(quote.inAmountAtomic), input.decimals)
  const outAmount = atomicToNumber(
    BigInt(quote.outAmountAtomic),
    output.decimals
  )
  const minOut = atomicToNumber(BigInt(quote.minOutAtomic), output.decimals)
  const rate = inAmount > 0 ? outAmount / inAmount : 0
  const impactHigh = quote.priceImpactPct > 1
  const preReviewLines: FeeLineDto[] = []
  if (quote.platformFee) {
    preReviewLines.push({
      kind: "cantle_swap",
      label: `Cantle swap fee (${(quote.platformFee.bps / 100).toFixed(2)}%)`,
      amountAtomic: quote.platformFee.amountAtomic,
      mint: quote.platformFee.mint,
      decimals: output.decimals,
      bps: quote.platformFee.bps,
    })
  }
  if (quote.venueFee) {
    preReviewLines.push({
      kind: "venue",
      label: `Jupiter swap fee (${(quote.venueFee.bps / 100).toFixed(2)}%)`,
      amountAtomic: quote.venueFee.amountAtomic,
      mint: quote.venueFee.mint,
      decimals: quote.venueFee.decimals,
      bps: quote.venueFee.bps,
    })
  }
  const shownLines: FeeLineDto[] = lines ?? preReviewLines
  const symbolFor = (mint: string | null) =>
    mint === null
      ? "SOL"
      : mint === output.mint
        ? output.symbol
        : mint === input.mint
          ? input.symbol
          : (swapTokenByMint(mint)?.symbol ?? "tokens")

  return (
    <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm">
      {lines === null ? (
        <div className="flex items-center justify-between gap-3 border-b border-border pb-1.5 text-xs text-muted-foreground">
          <span>Quote</span>
          <span className="font-mono tabular-nums">
            refresh in {refreshIn}s
          </span>
        </div>
      ) : null}
      <dl className="divide-y divide-border">
        <Row label="Rate">
          1 {input.symbol} ≈ {formatTokenAmount(rate)} {output.symbol}
        </Row>
        <Row label="Minimum received">
          {formatTokenAmount(minOut)} {output.symbol}
        </Row>
        <Row label="Price impact">
          <span className={impactHigh ? "text-destructive" : undefined}>
            {formatPercent(quote.priceImpactPct / 100)}
            {impactHigh ? " · high" : ""}
          </span>
        </Row>
        <Row label="Route">{quote.routeLabel}</Row>
        {shownLines.map((l) => (
          <Row key={`${l.kind}:${l.label}`} label={l.label}>
            {formatTokenAmount(
              atomicToNumber(BigInt(l.amountAtomic), l.decimals)
            )}{" "}
            {symbolFor(l.mint)}
          </Row>
        ))}
        {!quote.platformFee ? <Row label="Cantle swap fee">None</Row> : null}
      </dl>
      {lines === null ? (
        <p className="pt-2 text-xs text-muted-foreground">
          Estimate. Review to see the network fee and the simulated result.
        </p>
      ) : null}
    </div>
  )
}
