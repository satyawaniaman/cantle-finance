import type { Metadata } from "next"

import { RewardsView } from "@/components/rewards/rewards-view"

export const metadata: Metadata = {
  title: "Rewards",
  description:
    "Cantle points for lending, borrowing, swapping and staking, with a leaderboard and referrals.",
}

export default function RewardsPage() {
  return <RewardsView />
}
