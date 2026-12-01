"use client"

import { IconGift } from "@tabler/icons-react"

import { HowToEarn } from "@/components/rewards/how-to-earn"
import { Leaderboard } from "@/components/rewards/leaderboard"
import { ReferralCard } from "@/components/rewards/referral-card"
import { StatCards } from "@/components/rewards/stat-cards"
import { EmptyState } from "@/components/shell/empty-state"
import { PageHeader } from "@/components/shell/page-header"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  RewardsUnavailableError,
  usePointsSettle,
  useRewards,
} from "@/hooks/use-rewards"
import { useActiveSolanaWallet } from "@/lib/privy/wallet"

// The Rewards page (design §3.7, AC-5h.1): a page header, the hero row of
// three stats, then "How to earn | Leaderboard | Referrals" underline tabs.
// With no database configured the API answers 503 and the page says so.

export function RewardsView() {
  const { active } = useActiveSolanaWallet()
  const wallet = active?.address ?? null
  const query = useRewards(wallet)
  const unavailable = query.error instanceof RewardsUnavailableError
  usePointsSettle(wallet, query.isSuccess)
  const data = query.data ?? null

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Rewards"
        subtitle="Earn points for lending, borrowing, swapping and staking. Points are off-chain, are not a claim on $CANTLE or any other token, and no conversion is published."
      />

      {unavailable ? (
        <div className="rounded-xl border border-border bg-card">
          <EmptyState
            role="status"
            icon={IconGift}
            title="Rewards are not live yet"
            hint="Points start counting when Rewards opens. Transactions you make before then are not credited."
          />
        </div>
      ) : (
        <StatCards data={data} loading={query.isPending} />
      )}

      <Tabs defaultValue="earn" className="gap-4">
        <TabsList variant="line">
          <TabsTrigger value="earn">How to earn</TabsTrigger>
          <TabsTrigger value="leaderboard">Leaderboard</TabsTrigger>
          {unavailable ? null : (
            <TabsTrigger value="referrals">Referrals</TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="earn">
          {data ? (
            <HowToEarn rates={data.rates} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Deposit, borrow, swap and stake on Cantle. Lending and staking
              points unlock after 7 days, against what you still hold then.
            </p>
          )}
        </TabsContent>
        <TabsContent value="leaderboard">
          <Leaderboard enabled={!unavailable} wallet={wallet} />
        </TabsContent>
        {unavailable ? null : (
          <TabsContent value="referrals">
            <ReferralCard
              wallet={wallet}
              code={data?.referralCode ?? null}
              referees={data?.referees ?? 0}
              referralPoints={data?.referralPoints ?? "0"}
            />
          </TabsContent>
        )}
      </Tabs>
    </div>
  )
}
