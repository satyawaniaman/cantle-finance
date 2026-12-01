"use client"

import {
  IconLayoutDashboard,
  IconPigMoney,
  IconRefresh,
  IconWallet,
} from "@tabler/icons-react"
import { useState } from "react"

import {
  OverviewCard,
  OverviewSkeleton,
} from "@/components/account/overview-card"
import {
  PositionList,
  PositionRowsSkeleton,
} from "@/components/account/position-list"
import { WalletBalances } from "@/components/account/wallet-balances"
import { POOL_LABELS, POOL_ORDER } from "@/components/dashboard/pool-tabs"
import { EmptyState } from "@/components/shell/empty-state"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useBalances } from "@/hooks/use-balances"
import { useFirstLoadEnter } from "@/hooks/use-first-load-enter"
import { usePositions } from "@/hooks/use-positions"
import { isMarketId } from "@/lib/markets/ids"
import type { MarketId } from "@/lib/markets/types"
import { useActiveSolanaWallet } from "@/lib/privy/wallet"

// The right-rail account panel (design §3.7, AC-5e.1, AC-5e.2): a venue
// filter and an Overview toggle, the overview card, then "Positions |
// Wallet" underline tabs holding the deposited and borrowed lists and the
// wallet balances. Sticky beside the table from lg. Disconnected, it asks
// the visitor to connect; connected with no positions, to deposit.

type VenueFilter = "all" | MarketId

const VENUES: { value: VenueFilter; label: string }[] = [
  { value: "all", label: "All" },
  ...POOL_ORDER.map((id) => ({ value: id, label: POOL_LABELS[id] })),
]

const RAIL =
  "flex min-w-0 flex-col gap-4 lg:sticky lg:top-20 lg:max-h-[calc(100svh-6rem)] lg:overflow-y-auto"

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card">{children}</div>
  )
}

export function AccountPanel() {
  const { active } = useActiveSolanaWallet()
  const owner = active?.address ?? null
  const positions = usePositions(owner)
  const balances = useBalances(owner)
  const [venue, setVenue] = useState<VenueFilter>("all")
  const [overview, setOverview] = useState(true)
  const enter = useFirstLoadEnter(!positions.isPending)

  if (owner === null) {
    return (
      <aside aria-labelledby="account-heading" className={RAIL}>
        <Card>
          <h2 id="account-heading" className="px-4 pt-3 text-lg font-medium">
            Account
          </h2>
          <EmptyState
            icon={IconWallet}
            title="No wallet connected"
            hint="Connect your wallet to view your positions."
          />
        </Card>
      </aside>
    )
  }

  const all = positions.data?.positions ?? []
  const shown = venue === "all" ? all : all.filter((p) => p.marketId === venue)
  const degraded = positions.data?.degraded ?? []

  return (
    <aside aria-labelledby="account-heading" className={RAIL}>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <h2 id="account-heading" className="text-lg font-medium">
            Account
          </h2>
          <div className="flex items-center gap-2">
            <span
              id="account-venue-label"
              className="text-xs text-muted-foreground"
            >
              Venue
            </span>
            <Select
              items={VENUES}
              value={venue}
              onValueChange={(v) => {
                if (v === "all" || isMarketId(v)) setVenue(v)
              }}
            >
              <SelectTrigger size="sm" aria-labelledby="account-venue-label">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {VENUES.map((v) => (
                  <SelectItem key={v.value} value={v.value}>
                    {v.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              aria-pressed={overview}
              onClick={() => setOverview((o) => !o)}
            >
              <IconLayoutDashboard aria-hidden />
              Overview
            </Button>
          </div>
        </div>

        {positions.isPending ? (
          <div aria-busy="true">
            <span className="sr-only">Loading positions</span>
            {overview ? <OverviewSkeleton /> : null}
          </div>
        ) : positions.isError ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 border-t border-border px-4 py-3 text-sm text-muted-foreground"
          >
            Positions are unavailable right now.
            <Button
              variant="outline"
              size="sm"
              onClick={() => void positions.refetch()}
              disabled={positions.isFetching}
              aria-busy={positions.isFetching}
            >
              <IconRefresh aria-hidden />
              Retry
            </Button>
          </div>
        ) : shown.length === 0 ? (
          <div className="border-t border-border">
            <EmptyState
              icon={IconPigMoney}
              title="No positions yet"
              hint="Get started by depositing assets."
              className="py-8"
            />
          </div>
        ) : overview ? (
          <div
            className={enter.className}
            onAnimationEnd={enter.onAnimationEnd}
          >
            <OverviewCard positions={shown} />
          </div>
        ) : null}

        {degraded.length > 0 ? (
          <p
            role="status"
            className="border-t border-border px-4 py-2 text-xs text-muted-foreground"
          >
            {degraded.map((id) => POOL_LABELS[id]).join(", ")} positions are
            unavailable right now.
          </p>
        ) : null}
      </Card>

      <Card>
        <Tabs defaultValue="positions" className="gap-0">
          <TabsList variant="line" className="px-4">
            <TabsTrigger value="positions">Positions</TabsTrigger>
            <TabsTrigger value="wallet">Wallet</TabsTrigger>
          </TabsList>
          <TabsContent value="positions" className="pb-1">
            {positions.isPending ? (
              <div aria-busy="true">
                <PositionRowsSkeleton />
              </div>
            ) : (
              <div
                className={enter.className}
                onAnimationEnd={enter.onAnimationEnd}
              >
                <PositionList kind="deposits" positions={shown} />
                <PositionList kind="borrows" positions={shown} />
              </div>
            )}
          </TabsContent>
          <TabsContent value="wallet" className="pb-1">
            <WalletBalances
              balances={balances.data}
              loading={balances.isPending}
              failed={balances.isError}
            />
          </TabsContent>
        </Tabs>
      </Card>
    </aside>
  )
}
