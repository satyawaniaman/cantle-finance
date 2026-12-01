// The "How to earn" rates the Rewards page shows (design §14.4). Pure.
// The API filters out the xStock rows for xStock-restricted visitors
// (addendum M2); the UI only reflects the result.

export interface RateRow {
  action: string
  label: string
  points: string
  xstock: boolean
}

export const RATES: readonly RateRow[] = [
  {
    action: "deposit",
    label: "Deposit on Kamino or Jupiter Lend",
    points: "1 point per $ held, unlocks after 7 days",
    xstock: false,
  },
  {
    action: "deposit-xstock",
    label: "Deposit xStocks as collateral",
    points: "1 point per $ held, unlocks after 7 days",
    xstock: true,
  },
  {
    action: "borrow",
    label: "Borrow",
    points: "2 points per $ borrowed, unlocks after 7 days",
    xstock: false,
  },
  {
    action: "swap",
    label: "Swap on Cantle",
    points: "0.1 point per $ swapped, up to 1,000 a day",
    xstock: false,
  },
  {
    action: "swap-xstock",
    label: "Buy or sell xStocks on Cantle",
    points: "0.1 point per $ swapped, up to 1,000 a day",
    xstock: true,
  },
  {
    action: "stake",
    label: "Stake $CANTLE",
    points: "1 point per $ staked, unlocks after 7 days",
    xstock: false,
  },
  {
    action: "referral",
    label: "Refer a friend",
    points: "10% of the points your referees earn",
    xstock: false,
  },
]

export function ratesFor(xstockRestricted: boolean): RateRow[] {
  return RATES.filter((r) => !xstockRestricted || !r.xstock)
}
