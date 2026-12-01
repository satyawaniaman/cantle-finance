// The product registry: what the Cantle app does at launch, written from
// docs/product-vision.md, the source of truth for every public claim. The
// docs overview reads from here, so a product is described one way.
//
// Present tense. No numbers other than Cantle's own fees: rates, limits and
// liquidity come from the venues live.

import {
  IconArrowsExchange,
  IconCoin,
  IconGift,
  IconLayoutDashboard,
  IconStack2,
  type TablerIcon,
} from "@tabler/icons-react"

export interface Product {
  /** kebab-case id. */
  id: string
  name: string
  /** At most 8 words. */
  tagline: string
  /** One or two sentences. */
  summary: string
  bullets: readonly string[]
  docsHref: string
  icon: TablerIcon
}

export const PRODUCTS: readonly Product[] = [
  {
    id: "dashboard",
    name: "Lend",
    tagline: "Deposit on Kamino and Jupiter Lend",
    summary:
      "Three pools in one table — Kamino xStocks, Kamino Main and Jupiter Lend — with deposit and borrow APY on one basis.",
    bullets: [
      "Positions stay native on the venue you pick",
      "Health factor before and after every action",
    ],
    docsHref: "/docs/dashboard",
    icon: IconLayoutDashboard,
  },
  {
    id: "borrowing",
    name: "Borrow",
    tagline: "Borrow against your deposits, on your venue",
    summary:
      "Borrow USDC, SOL or other assets against your deposits, including xStocks, with every fee and the liquidation price shown first.",
    bullets: [
      "0.10% origination fee, shown on its own line",
      "Deposit + borrow and repay + withdraw in one step",
    ],
    docsHref: "/docs/borrowing",
    icon: IconCoin,
  },
  {
    id: "swap",
    name: "Swap",
    tagline: "Swap tokens and buy xStocks via Jupiter",
    summary:
      "Jupiter's router finds the route; Cantle shows the minimum received, price impact and fees before you sign.",
    bullets: [
      "0.20% platform fee in the quote",
      "Your wallet signs; the swap is simulated first",
    ],
    docsHref: "/docs/swap",
    icon: IconArrowsExchange,
  },
  {
    id: "rewards",
    name: "Rewards",
    tagline: "Points for verified activity",
    summary:
      "Points for deposits, borrows, swaps and staking, credited from confirmed transactions only.",
    bullets: [
      "7-day vesting against what you still hold",
      "Referrals earn 10%",
    ],
    docsHref: "/docs/rewards",
    icon: IconGift,
  },
  {
    id: "staking",
    name: "$CANTLE",
    tagline: "Buybacks from fees, rewards for stakers",
    summary:
      "Weekly buybacks from fee revenue: half burned, half to stakers on Streamflow. Not investment advice. No promise of returns.",
    bullets: [
      "Every buyback published on chain",
      "Stake from the $CANTLE page",
    ],
    docsHref: "/docs/staking",
    icon: IconStack2,
  },
]

export function productById(id: string): Product | undefined {
  return PRODUCTS.find((p) => p.id === id)
}
