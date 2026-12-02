"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"

import { AssetCell } from "@/components/dashboard/asset-cell"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { PRICE_SCALE, atomicToNumber } from "@/lib/borrow/limit"
import {
  formatBpsRatio,
  formatPercent,
  formatTokenAmount,
  formatUsdCompact,
} from "@/lib/format"
import type { AssetMarket, LendAction } from "@/lib/markets/types"
import { cn } from "@/lib/utils"

// One Dashboard row (AC-5b.3, AC-5b.7, AC-5b.10, AC-5b.11). APYs are shown
// as the adapter returned them, already on one APY basis. A row opens the
// action box through `?asset=&action=` (the dialog lands with the action
// box); a row whose price is updating has no action. Under `sm` the cells
// stack, each with its column name.

const CELL =
  "px-2 py-2 align-middle max-sm:flex max-sm:items-baseline max-sm:justify-between max-sm:px-0 max-sm:py-1 max-sm:text-right max-sm:before:text-xs max-sm:before:text-muted-foreground max-sm:before:content-[attr(data-label)] sm:text-right"

const DOTTED =
  "underline decoration-muted-foreground decoration-dotted underline-offset-4"

export function actionHref(
  m: Pick<AssetMarket, "id" | "marketId">,
  action: LendAction
): string {
  const params = new URLSearchParams({
    pool: m.marketId,
    asset: m.id,
    action,
  })
  return `/?${params}`
}

function defaultAction(m: AssetMarket): LendAction {
  if (!m.canDeposit && m.canBorrow) return "borrow"
  return "deposit"
}

function TipFigure({
  tip,
  className,
  children,
}: {
  tip: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "inline-flex flex-col items-end rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
              className
            )}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  )
}

function AmountFigure({
  amount,
  usd,
  capHit,
}: {
  amount: number
  usd: number
  /** Tooltip text when the cap is hit; the figure is dimmed. */
  capHit: string | null
}) {
  const figure = (
    <>
      <span className={cn("font-mono tabular-nums", capHit && DOTTED)}>
        {formatTokenAmount(amount)}
      </span>
      <span className="font-mono tabular-nums text-xs text-muted-foreground">
        {formatUsdCompact(usd)}
      </span>
    </>
  )
  if (!capHit) {
    return <span className="inline-flex flex-col items-end">{figure}</span>
  }
  return (
    <TipFigure tip={capHit} className="opacity-50">
      {figure}
    </TipFigure>
  )
}

export function MarketRow({ market: m }: { market: AssetMarket }) {
  const router = useRouter()
  const actionable = m.priceValid
  const href = actionable ? actionHref(m, defaultAction(m)) : null
  const price = atomicToNumber(m.priceScaled, PRICE_SCALE)
  const borrowable = m.debtToken !== null && m.kind !== "jupiter-earn"
  const ltvLabel = m.maxLtvBps > 0n ? formatBpsRatio(m.maxLtvBps) : "0"
  const suffix =
    m.kind === "jupiter-vault" && m.debtToken
      ? `→ ${m.debtToken.symbol}`
      : undefined

  return (
    <tr
      onClick={href ? () => router.push(href, { scroll: false }) : undefined}
      aria-disabled={!actionable || undefined}
      className={cn(
        "border-t border-border/60 max-sm:block max-sm:px-3 max-sm:py-3 sm:h-14",
        href ? "cursor-pointer hover:bg-muted/40" : "opacity-80"
      )}
    >
      <th
        scope="row"
        className="px-3 py-2 text-left font-normal max-sm:block max-sm:px-0 max-sm:pb-2"
      >
        {href ? (
          <Link
            href={href}
            scroll={false}
            onClick={(e) => e.stopPropagation()}
            aria-label={`${m.token.symbol} on ${m.venueLabel}: open actions`}
            className="block rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <AssetCell
              token={m.token}
              price={price}
              priceValid={m.priceValid}
              kaminoOnly={m.kaminoOnly}
              suffix={suffix}
            />
          </Link>
        ) : (
          <AssetCell
            token={m.token}
            price={price}
            priceValid={m.priceValid}
            kaminoOnly={m.kaminoOnly}
            suffix={suffix}
          />
        )}
      </th>
      <td data-label="Deposits" className={CELL}>
        <AmountFigure
          amount={atomicToNumber(m.totalDepositsAtomic, m.token.decimals)}
          usd={m.depositsUsd}
          capHit={
            m.depositCapRemainingAtomic === 0n
              ? "Deposit limit reached: this market accepts no new deposits right now."
              : null
          }
        />
      </td>
      <td data-label="Borrows" className={CELL}>
        {borrowable && m.debtToken ? (
          <AmountFigure
            amount={atomicToNumber(m.totalBorrowsAtomic, m.debtToken.decimals)}
            usd={m.borrowsUsd}
            capHit={
              m.borrowCapRemainingAtomic === 0n
                ? "Borrow limit reached: no more can be borrowed here right now."
                : null
            }
          />
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
      <td data-label="Max LTV / BW" className={CELL}>
        {m.kind === "jupiter-earn" ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <TipFigure
            tip={`Max LTV ${formatPercent(Number(m.maxLtvBps) / 10_000)} · Liquidation threshold ${formatPercent(Number(m.liquidationThresholdBps) / 10_000)} · Borrow weight ${formatBpsRatio(m.borrowFactorBps, true)}`}
          >
            <span className="font-mono tabular-nums">
              <span className={DOTTED}>{ltvLabel}</span>
              <span className="text-muted-foreground"> / </span>
              {formatBpsRatio(m.borrowFactorBps, true)}
            </span>
          </TipFigure>
        )}
      </td>
      <td data-label="Deposit APY" className={CELL}>
        <span className="font-mono tabular-nums">
          {formatPercent(m.depositApy)}
        </span>
        {m.isXStock ? (
          <Link
            href={`/swap?output=${m.token.mint}`}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Buy ${m.token.symbol} on Swap`}
            className="block text-xs text-primary underline-offset-2 hover:underline"
          >
            Buy
          </Link>
        ) : null}
      </td>
      <td data-label="Borrow APY" className={CELL}>
        <span className="font-mono tabular-nums">
          {m.borrowApy === null ? "—" : formatPercent(m.borrowApy)}
        </span>
      </td>
    </tr>
  )
}
