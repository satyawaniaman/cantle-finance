"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"

import { ActionBox } from "@/components/action/action-box"
import { TokenIcon } from "@/components/dashboard/asset-cell"
import { POOL_LABELS } from "@/components/dashboard/pool-tabs"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { useBalances } from "@/hooks/use-balances"
import { useMarkets } from "@/hooks/use-markets"
import { usePositions } from "@/hooks/use-positions"
import { parseAssetId } from "@/lib/markets/ids"
import type {
  AssetMarket,
  LendAction,
  VenuePosition,
} from "@/lib/markets/types"
import { useActiveSolanaWallet } from "@/lib/privy/wallet"

// The action dialog (design §3.7): opened by `?asset=<assetId>&action=`
// from a Dashboard row or an account-panel row, always for the venue and
// market that row belongs to (the user picks the venue). Closing it drops
// both parameters and keeps the pool tab.

const WSOL_MINT = "So11111111111111111111111111111111111111112"
const ACTIONS: readonly LendAction[] = [
  "deposit",
  "withdraw",
  "borrow",
  "repay",
]

function positionFor(
  market: AssetMarket,
  positions: readonly VenuePosition[]
): VenuePosition | null {
  if (market.kind === "kamino-reserve") {
    return positions.find((p) => p.marketId === market.marketId) ?? null
  }
  if (market.kind === "jupiter-vault") {
    return (
      positions.find((p) => p.handle.startsWith(`vault:${market.ref}:`)) ?? null
    )
  }
  return positions.find((p) => p.handle === `earn:${market.ref}`) ?? null
}

// The action box's shape while its market loads: the tab strip, the amount
// field and the preview frame with its real labels, and the primary button
// kept real but disabled and busy. Only the values are placeholders.
function ActionBoxSkeleton({ action }: { action: LendAction }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <Skeleton className="h-8 w-full rounded-lg" />
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">
          {action[0].toUpperCase()}
          {action.slice(1)} amount
        </span>
        <Skeleton className="h-10 w-full rounded-lg" />
      </div>
      <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm">
        <dl className="divide-y divide-border">
          {["Health factor", "Liquidation price"].map((label) => (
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
      </div>
      <Button size="lg" className="h-10 w-full" disabled aria-busy>
        Loading market…
      </Button>
    </div>
  )
}

export function ActionDialog() {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const asset = params.get("asset")
  const parsed = asset ? parseAssetId(asset) : null
  const rawAction = params.get("action")
  const action: LendAction = ACTIONS.includes(rawAction as LendAction)
    ? (rawAction as LendAction)
    : "deposit"

  const { active } = useActiveSolanaWallet()
  const owner = active?.address ?? null
  const markets = useMarkets(parsed?.marketId ?? "kamino-main")
  const positions = usePositions(owner)
  const balances = useBalances(owner)

  const open = parsed !== null
  const rows = markets.data?.markets ?? []
  const market = asset ? rows.find((m) => m.id === asset) : undefined
  const position =
    market && positions.data
      ? positionFor(market, positions.data.positions)
      : null
  const restricted = position?.restricted ?? false

  function close() {
    const next = new URLSearchParams(params)
    next.delete("asset")
    next.delete("action")
    const query = next.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }

  function walletBalanceOf(mint: string): bigint | null {
    if (!balances.data) return null
    if (mint === WSOL_MINT) return balances.data.lamports
    return balances.data.tokens.find((t) => t.mint === mint)?.amountAtomic ?? 0n
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? undefined : close())}>
      <DialogContent className="max-sm:inset-x-0 max-sm:top-auto max-sm:bottom-0 max-sm:max-h-[92svh] max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:overflow-y-auto max-sm:rounded-b-none max-sm:pb-[calc(1rem+env(safe-area-inset-bottom))] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {market ? <TokenIcon token={market.token} size={24} /> : null}
            {market
              ? `${market.token.symbol}${market.kind === "jupiter-vault" && market.debtToken ? ` / ${market.debtToken.symbol}` : ""}`
              : "Asset"}
          </DialogTitle>
          <DialogDescription>
            {parsed
              ? `${POOL_LABELS[parsed.marketId]} · ${market?.venueLabel ?? ""}`
              : ""}
          </DialogDescription>
        </DialogHeader>
        {market && !restricted ? (
          <ActionBox
            // Remount per asset and action so no state crosses rows.
            key={`${market.id}:${action}:${owner ?? "anon"}`}
            market={market}
            rows={rows}
            position={position}
            owner={owner}
            walletBalanceOf={walletBalanceOf}
            initialAction={action}
          />
        ) : markets.isPending ? (
          <ActionBoxSkeleton action={action} />
        ) : (
          <p role="alert" className="text-sm text-muted-foreground">
            {restricted
              ? "This position can only be managed on the venue from your region."
              : "This asset isn't available here."}
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}
