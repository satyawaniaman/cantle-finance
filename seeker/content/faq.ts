// The FAQ data for the docs FAQ page (/docs/faq). Written from
// docs/product-vision.md only; no claims beyond it.
//
// Answers may carry link hints: { href, label } renders as a TextLink after
// the answer.

export interface FaqItem {
  q: string
  a: string
  link?: { href: string; label: string }
}

export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    q: "What is Cantle?",
    a: "A non-custodial Solana lending app. You lend and borrow on Kamino and Jupiter Lend, swap through Jupiter, earn points, and stake $CANTLE, from one screen. Cantle writes no smart contracts.",
  },
  {
    q: "Does Cantle hold my funds or move my position?",
    a: "No. Positions stay native on the venue that holds them, and you sign every transaction in your own wallet. Cantle never holds funds or keys, and never moves or refinances a position on its own.",
  },
  {
    q: "What does Cantle charge?",
    a: "A 0.10% origination fee on borrows and a 0.20% platform fee on swaps, at launch. Deposits, withdrawals, repayments and staking carry no Cantle fee. Every fee is a separate line in the preview before you sign.",
    link: { href: "/docs/fees", label: "Fees" },
  },
  {
    q: "Why are rates converted to one basis?",
    a: "Jupiter Lend quotes a nominal rate and Kamino quotes an APY. Cantle converts the Jupiter figure to APY (e^r − 1) and uses Kamino's as-is, so every row reads on one basis.",
  },
  {
    q: "Why can a market show “Price updating”?",
    a: "Tokenized-stock prices pause outside market hours, and an oracle can go stale. Cantle labels that state and will not build a transaction against a market without a valid price.",
  },
  {
    q: "Which assets can I use?",
    a: "The Kamino xStocks market (10 xStocks and USDC), the Kamino Main market (SOL, stablecoins, BTC, ETH and liquid staking tokens), and Jupiter Lend's xStock vaults and Earn. xStocks are not offered to US persons or in Canada, the UK or Australia.",
    link: { href: "/docs/supported-assets", label: "Supported assets" },
  },
  {
    q: "Is there a Cantle token?",
    a: "Yes. $CANTLE (fixed supply 1,000,000,000) launches 4 November 2026 on a Meteora DAMM v2 pool: no presale, no private round, a 2% pool fee. The team holds 5%, vested over 6 months with no cliff. Weekly buybacks from fee revenue are half burned and half paid to stakers. Not investment advice. No promise of returns.",
    link: { href: "/docs/token", label: "Token" },
  },
  {
    q: "How do points work?",
    a: "Points come only from confirmed Cantle transactions the server verifies on chain. Lending and staking points vest for 7 days against what you still hold. Points do not convert into $CANTLE.",
    link: { href: "/rewards", label: "See Rewards" },
  },
]
