"use client"

import { HealthBadge } from "@/components/account/health-badge"
import { PRICE_SCALE, atomicToNumber } from "@/lib/borrow/limit"
import { formatPercent, formatTokenAmount, formatUsdPrice } from "@/lib/format"
import type { FeeLine, TxPreview } from "@/lib/markets/types"

// The action box preview (AC-5d.3, AC-5d.4, design §12.4). Before review it
// shows the live preview computed in the browser (Cantle fee, health before
// → after, liquidation price, net received); after review the server's
// authoritative preview replaces it, adding the venue fee, network fee and
// rent lines, each on its own row, and the borrow APY before → after.

export interface LivePreview {
  /** The Cantle origination fee line, when it applies. */
  lines: FeeLine[]
  healthBeforeBps: bigint | null
  /** "unknown" when a leg's price is updating (shows "—"). */
  healthAfterBps: bigint | null | "unknown"
  liquidationPriceScaled: bigint | null
  netReceived: { atomic: bigint; decimals: number; symbol: string } | null
}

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

function lineValue(line: FeeLine, symbolFor: (mint: string | null) => string) {
  const amount = formatTokenAmount(
    atomicToNumber(line.amountAtomic, line.decimals)
  )
  const bps =
    line.bps !== null && line.bps > 0
      ? `${formatPercent(line.bps / 10_000)} · `
      : ""
  return `${bps}${amount} ${symbolFor(line.mint)}`
}

function Health({
  before,
  after,
}: {
  before: bigint | null
  after: bigint | null | "unknown"
}) {
  return (
    <span className="inline-flex flex-wrap items-baseline justify-end gap-1.5">
      <HealthBadge hfBps={before} />
      <span aria-hidden className="text-muted-foreground">
        →
      </span>
      <span className="sr-only">after</span>
      {after === "unknown" ? (
        <span className="text-muted-foreground">— (price updating)</span>
      ) : (
        <HealthBadge hfBps={after} />
      )}
    </span>
  )
}

function price(scaled: bigint | null): string {
  if (scaled === null) return "—"
  return `$${formatUsdPrice(atomicToNumber(scaled, PRICE_SCALE))}`
}

export function PreviewLines({
  live,
  server,
  netReceived,
  symbolFor,
  showHealth,
}: {
  live: LivePreview
  /** The server preview after review; replaces the live figures. */
  server: TxPreview | null
  /** Net received for the server view (symbol and decimals from the row). */
  netReceived: { decimals: number; symbol: string } | null
  symbolFor: (mint: string | null) => string
  /** False for Earn (no health factor). */
  showHealth: boolean
}) {
  const lines = server ? server.lines : live.lines
  const before = server ? server.healthBeforeBps : live.healthBeforeBps
  const after = server ? server.healthAfterBps : live.healthAfterBps
  const liq = server
    ? server.liquidationPriceAfterScaled
    : live.liquidationPriceScaled
  const net =
    server && netReceived && server.netReceivedAtomic !== null
      ? { atomic: server.netReceivedAtomic, ...netReceived }
      : server
        ? null
        : live.netReceived

  return (
    <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm">
      <p className="sr-only">
        {server ? "Reviewed transaction preview" : "Estimated preview"}
      </p>
      <dl className="divide-y divide-border">
        {lines.map((line) => (
          <Row key={`${line.kind}:${line.label}`} label={line.label}>
            {lineValue(line, symbolFor)}
          </Row>
        ))}
        {net ? (
          <Row label="You receive">
            {formatTokenAmount(atomicToNumber(net.atomic, net.decimals))}{" "}
            {net.symbol}
          </Row>
        ) : null}
        {showHealth ? (
          <Row label="Health factor">
            <Health before={before} after={after} />
          </Row>
        ) : null}
        {showHealth ? <Row label="Liquidation price">{price(liq)}</Row> : null}
        {server &&
        server.borrowApyBefore !== null &&
        server.borrowApyAfter !== null ? (
          <Row label="Borrow APY">
            {formatPercent(server.borrowApyBefore)} →{" "}
            {formatPercent(server.borrowApyAfter)}
          </Row>
        ) : null}
      </dl>
      {server && !server.simulation.complete ? (
        <p className="pt-2 text-xs text-muted-foreground">
          Step 2 is checked by the network when you sign it.
        </p>
      ) : null}
      {!server ? (
        <p className="pt-2 text-xs text-muted-foreground">
          Estimate. Review to see the network fee, account rent and the
          simulated result.
        </p>
      ) : null}
    </div>
  )
}
