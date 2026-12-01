import { Stat } from "@/components/shell/stat"
import { CANTLE_LAUNCH, CANTLE_LAUNCH_COPY } from "@/lib/token/cantle"

// The pre-launch hero row: the three facts a visitor needs first, in the
// same big-number cell layout as the live $CANTLE KPI row. Static, so it
// gets no skeleton and no first-load animation.

const CELL = "px-5 py-5"

export function LaunchHero() {
  const date = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${CANTLE_LAUNCH.date}T00:00:00Z`))
  const c = CANTLE_LAUNCH_COPY

  return (
    <dl className="grid divide-border rounded-xl border border-border bg-card max-sm:divide-y sm:grid-cols-3 sm:divide-x">
      <Stat
        label="Launch date"
        size="hero"
        value={date}
        sub={`on ${c.venue}`}
        className={CELL}
      />
      <Stat
        label="Total supply"
        size="hero"
        value={c.supply}
        sub="$CANTLE, fixed"
        className={CELL}
      />
      <Stat
        label="Team"
        size="hero"
        value={c.team}
        sub={`linear over ${c.vesting}, ${c.cliff}`}
        className={CELL}
      />
    </dl>
  )
}
