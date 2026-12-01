"use client"

import { IconExternalLink } from "@tabler/icons-react"
import Link from "next/link"

import { TokenIcon } from "@/components/dashboard/asset-cell"
import { POOL_LABELS } from "@/components/dashboard/pool-tabs"
import { Skeleton } from "@/components/ui/skeleton"
import type { Protocol } from "@/lib/jupiter/xstocks"
import { PRICE_SCALE, atomicToNumber } from "@/lib/borrow/limit"
import { formatTokenAmount, formatUsdCompact } from "@/lib/format"
import type {
  LendAction,
  PositionLeg,
  VenuePosition,
} from "@/lib/markets/types"
import { cn } from "@/lib/utils"

// "Deposited assets (n)" and "Borrowed assets (n)" (design §3.7, AC-5e.1,
// AC-5e.6). A row opens the action box on Withdraw or Repay for that leg.
// A leg on a reserve Cantle does not list (`registered: false`) and every
// leg of a restricted position are read-only, with a link to manage them
// on the venue instead.

export const VENUE_URLS: Record<Protocol, string> = {
  kamino: "https://app.kamino.finance",
  jupiter: "https://jup.ag/lend",
}

/** Display USD of one leg at its operate price. */
export function legUsd(leg: PositionLeg): number {
  return (
    atomicToNumber(leg.amountAtomic, leg.token.decimals) *
    atomicToNumber(leg.priceScaled, PRICE_SCALE)
  )
}

function VenueLink({
  position,
  label,
}: {
  position: VenuePosition
  label: string
}) {
  return (
    <a
      href={VENUE_URLS[position.venue]}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 rounded-sm text-xs text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
    >
      {label}
      <IconExternalLink aria-hidden className="size-3" />
    </a>
  )
}

function LegSummary({
  leg,
  position,
}: {
  leg: PositionLeg
  position: VenuePosition
}) {
  return (
    <>
      <span className="flex min-w-0 items-center gap-2.5">
        <TokenIcon token={leg.token} size={28} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium">
            {leg.token.symbol}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {POOL_LABELS[position.marketId]}
          </span>
        </span>
      </span>
      <span className="flex flex-col items-end">
        <span className="font-mono tabular-nums text-sm">
          {formatTokenAmount(
            atomicToNumber(leg.amountAtomic, leg.token.decimals)
          )}
        </span>
        <span className="font-mono tabular-nums text-xs text-muted-foreground">
          {formatUsdCompact(legUsd(leg))}
        </span>
      </span>
    </>
  )
}

function LegRow({
  leg,
  position,
  action,
}: {
  leg: PositionLeg
  position: VenuePosition
  action: LendAction
}) {
  const row = "flex items-center justify-between gap-3 px-4 py-2.5"

  if (!leg.registered) {
    return (
      <li className="border-t border-border/60">
        <div className={row}>
          <LegSummary leg={leg} position={position} />
        </div>
        <p className="flex items-center justify-between gap-2 px-4 pb-2.5 text-xs text-muted-foreground">
          Not listed on Cantle
          <VenueLink position={position} label="Manage on Kamino" />
        </p>
      </li>
    )
  }

  if (position.restricted) {
    return (
      <li className="border-t border-border/60">
        <div className={row}>
          <LegSummary leg={leg} position={position} />
        </div>
        <p className="flex items-center justify-end px-4 pb-2.5">
          <VenueLink
            position={position}
            label={`Manage this position on ${position.venueLabel}`}
          />
        </p>
      </li>
    )
  }

  const params = new URLSearchParams({
    pool: position.marketId,
    asset: leg.assetId,
    action,
  })
  return (
    <li className="border-t border-border/60">
      <Link
        href={`/?${params}`}
        scroll={false}
        aria-label={`${action === "withdraw" ? "Withdraw" : "Repay"} ${leg.token.symbol} on ${POOL_LABELS[position.marketId]}`}
        className={cn(
          row,
          "outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        )}
      >
        <LegSummary leg={leg} position={position} />
      </Link>
    </li>
  )
}

export function PositionList({
  kind,
  positions,
}: {
  kind: "deposits" | "borrows"
  positions: VenuePosition[]
}) {
  const title = kind === "deposits" ? "Deposited assets" : "Borrowed assets"
  const action: LendAction = kind === "deposits" ? "withdraw" : "repay"
  const legs = positions.flatMap((p) =>
    (kind === "deposits" ? p.deposits : p.borrows).map((leg) => ({
      leg,
      position: p,
    }))
  )

  const headingId = `positions-${kind}`
  return (
    <section aria-labelledby={headingId}>
      <h3
        id={headingId}
        className="flex items-center gap-2 px-4 pt-3 pb-2 text-[11px] font-medium tracking-wider text-muted-foreground uppercase"
      >
        {title}
        <span className="font-mono tabular-nums">{legs.length}</span>
      </h3>
      {legs.length === 0 ? (
        <p className="border-t border-border/60 px-4 py-3 text-sm text-muted-foreground">
          {kind === "deposits" ? "No deposits yet." : "No borrows yet."}
        </p>
      ) : (
        <ul>
          {legs.map(({ leg, position }) => (
            <LegRow
              key={`${position.id}:${leg.assetId}`}
              leg={leg}
              position={position}
              action={action}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

/** Two placeholder rows shaped like LegRow, for a pending positions read. */
export function PositionRowsSkeleton() {
  return (
    <ul aria-hidden>
      {[0, 1].map((i) => (
        <li
          key={i}
          className="flex items-center justify-between gap-3 border-t border-border/60 px-4 py-2.5"
        >
          <div className="flex items-center gap-2.5">
            <Skeleton className="size-7 rounded-full" />
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-3 w-14" />
              <Skeleton className="h-2.5 w-20" />
            </div>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-2.5 w-10" />
          </div>
        </li>
      ))}
    </ul>
  )
}
