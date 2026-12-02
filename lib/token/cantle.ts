// $CANTLE launch facts (design §17). Pure. The blog post keeps its own
// prose; cantle.test.ts checks that every display string below appears in
// it, so the page and the announcement cannot drift apart.

export const CANTLE_LAUNCH = {
  date: "2026-12-22",
  venue: "Meteora DAMM v2",
  totalSupply: 1_000_000_000,
  poolFeePct: 2,
  teamPct: 5,
  teamVesting: "linear over 6 months, no cliff",
  presale: false,
} as const

export const CANTLE_LAUNCH_COPY = {
  date: "22 December 2026",
  venue: "Meteora DAMM v2",
  supply: "1,000,000,000",
  poolFee: "2%",
  team: "5%",
  vesting: "six months",
  cliff: "no cliff",
  presale: "no presale",
} as const

/** Buyback mechanics shown on /cantle and in the docs (design §19.1). */
export const BUYBACK_POLICY = {
  cadence: "Weekly, Monday 14:00 UTC, for the previous Monday to Sunday",
  budget: "50% of the week's Cantle fee revenue",
  split: "50% burned, 50% to the $CANTLE staking reward pool",
  execution:
    "A Jupiter swap from the Squads treasury vault, in tranches of at most 0.5% price impact",
} as const

export const CANTLE_DECIMALS = 6
