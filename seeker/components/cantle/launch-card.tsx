import Link from "next/link"

import { BUYBACK_POLICY, CANTLE_LAUNCH_COPY } from "@/lib/token/cantle"

// The launch card (design §17, "Mint unset"): the announced launch facts
// and the buyback mechanics, with no price, chart or staking controls.

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-border py-2 first:border-t-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-mono tabular-nums">{value}</dd>
    </div>
  )
}

export function LaunchCard() {
  const c = CANTLE_LAUNCH_COPY
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section
        aria-labelledby="launch-title"
        className="rounded-xl border border-border bg-card p-4"
      >
        <h2 id="launch-title" className="pb-2 font-medium">
          Launches {c.date} on {c.venue}
        </h2>
        <dl className="text-sm">
          <Row label="Total supply" value={`${c.supply} $CANTLE, fixed`} />
          <Row label="Launch pool fee" value={c.poolFee} />
          <Row
            label="Team"
            value={`${c.team}, linear over ${c.vesting}, ${c.cliff}`}
          />
          <Row label="Sale" value={`${c.presale}, no private round`} />
        </dl>
        <p className="pt-3 text-sm text-muted-foreground">
          The contract address is announced only on this site and Cantle&apos;s
          official X and Telegram.{" "}
          <Link
            href="/blog/cantle-token-launch"
            className="text-primary underline-offset-2 hover:underline"
          >
            Read the launch post
          </Link>
          .
        </p>
      </section>
      <section
        aria-labelledby="mechanics-title"
        className="rounded-xl border border-border bg-card p-4"
      >
        <h2 id="mechanics-title" className="pb-2 font-medium">
          Buybacks and staking
        </h2>
        <dl className="text-sm">
          <Row label="Cadence" value={BUYBACK_POLICY.cadence} />
          <Row label="Budget" value={BUYBACK_POLICY.budget} />
          <Row label="Use" value={BUYBACK_POLICY.split} />
        </dl>
        <p className="pt-3 text-sm text-muted-foreground">
          {BUYBACK_POLICY.execution}. Every swap, burn and reward transaction is
          published on this page.{" "}
          <Link
            href="/docs/token"
            className="text-primary underline-offset-2 hover:underline"
          >
            Token docs
          </Link>
          .
        </p>
      </section>
    </div>
  )
}
