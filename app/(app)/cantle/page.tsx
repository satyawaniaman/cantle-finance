import type { Metadata } from "next"

import { CantleView } from "@/components/cantle/cantle-view"
import { Disclosure } from "@/components/cantle/disclosure"
import { LaunchCard } from "@/components/cantle/launch-card"
import { LaunchHero } from "@/components/cantle/launch-hero"
import { TokenHeader } from "@/components/cantle/token-header"
import { softBase58 } from "@/lib/fees/env-parse"

export const metadata: Metadata = {
  title: "$CANTLE",
  description:
    "$CANTLE launch details, Cantle fee revenue, weekly buybacks and staking.",
}

export default function CantlePage() {
  const mint =
    softBase58(
      process.env.NEXT_PUBLIC_CANTLE_MINT,
      "NEXT_PUBLIC_CANTLE_MINT"
    ) ?? null
  return (
    <div className="flex flex-col gap-6">
      {mint ? (
        <CantleView mint={mint} />
      ) : (
        <>
          <TokenHeader mint={null} />
          <LaunchHero />
        </>
      )}
      <LaunchCard />
      <Disclosure />
    </div>
  )
}
