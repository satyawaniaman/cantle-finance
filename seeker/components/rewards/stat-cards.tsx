import { Stat, StatSkeleton } from "@/components/shell/stat"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { RewardsSummaryDto } from "@/lib/points/schema"

// The Rewards hero row (design §3.7 Rewards, design.md "Layout"): total
// points with a pending line, points per day, and ranking, as big-number
// stats in one card. While the summary loads, the labels stay and only the
// values are placeholders.

const fmt = (s: string) => BigInt(s).toLocaleString("en-US")

function unlockDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })
}

function Pending({ data }: { data: RewardsSummaryDto }) {
  if (BigInt(data.pendingPoints) <= 0n) return "No points pending"
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            className="w-fit text-left underline decoration-dotted underline-offset-4"
          />
        }
      >
        {fmt(data.pendingPoints)} pending
        {data.nextUnlockAt
          ? ` · next unlock ${unlockDate(data.nextUnlockAt)}`
          : ""}
      </TooltipTrigger>
      <TooltipContent>
        Lending and staking points unlock 7 days after the transaction, counted
        against what you still hold then.
      </TooltipContent>
    </Tooltip>
  )
}

const CELL = "px-5 py-5"

export function StatCards({
  data,
  loading,
}: {
  data: RewardsSummaryDto | null
  loading: boolean
}) {
  return (
    <dl
      aria-busy={loading}
      className="grid divide-border rounded-xl border border-border bg-card max-sm:divide-y sm:grid-cols-3 sm:divide-x"
    >
      {loading ? (
        <>
          <StatSkeleton label="Total points" size="hero" sub className={CELL} />
          <StatSkeleton label="Points / day" size="hero" sub className={CELL} />
          <StatSkeleton label="Ranking" size="hero" sub className={CELL} />
        </>
      ) : (
        <>
          <Stat
            label="Total points"
            size="hero"
            value={data ? fmt(data.totalPoints) : "—"}
            sub={
              data ? <Pending data={data} /> : "Connect a wallet to see yours"
            }
            className={CELL}
          />
          <Stat
            label="Points / day"
            size="hero"
            value={data ? fmt(data.pointsPerDay) : "—"}
            sub="Current rate"
            className={CELL}
          />
          <Stat
            label="Ranking"
            size="hero"
            value={data?.rank ? `#${data.rank.toLocaleString("en-US")}` : "—"}
            sub="Points leaderboard"
            className={CELL}
          />
        </>
      )}
    </dl>
  )
}
