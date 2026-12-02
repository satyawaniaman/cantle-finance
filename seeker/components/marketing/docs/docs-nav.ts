// The docs registry: groups → pages. It is the single source for the docs
// sidebar, prev/next links, the ⌘K search index, generateStaticParams, and
// the sitemap — add a page here and it appears everywhere.
//
// `overview` maps to /docs itself; every other slug maps to /docs/<slug>.
// Whitepaper is not a docs page — it lives at top-level /whitepaper and is
// linked from the Deeper group.

export interface DocsPage {
  slug: string
  title: string
  description: string
  /** Extra search terms for the ⌘K filter. */
  keywords?: readonly string[]
}

export interface DocsGroup {
  group: string
  pages: readonly DocsPage[]
}

export const DOCS_GROUPS: readonly DocsGroup[] = [
  {
    group: "Start here",
    pages: [
      {
        slug: "overview",
        title: "Overview",
        description: "What Cantle is, what you can do, and where to go next.",
        keywords: ["intro", "welcome", "what is", "start"],
      },
      {
        slug: "quickstart",
        title: "Quickstart",
        description: "From a connected wallet to a signed transaction.",
        keywords: ["connect", "wallet", "first", "sign"],
      },
      {
        slug: "supported-assets",
        title: "Supported assets & venues",
        description:
          "Lending venues, multi-issuer stock trading, xStocks collateral, Jupiter Swap and Streamflow.",
        keywords: [
          "kamino",
          "jupiter",
          "xstocks",
          "tokenized stocks",
          "collateral",
          "streamflow",
        ],
      },
    ],
  },
  {
    group: "Using Cantle",
    pages: [
      {
        slug: "dashboard",
        title: "Dashboard & lending",
        description: "Pool tabs, the market table, deposits and withdrawals.",
        keywords: ["deposit", "withdraw", "apy", "pools", "table"],
      },
      {
        slug: "borrowing",
        title: "Borrowing & health",
        description: "Borrow and repay, pairs, the origination fee, health.",
        keywords: ["borrow", "repay", "loan", "ltv", "health"],
      },
      {
        slug: "swap",
        title: "Swap",
        description: "Swap tokens and trade tokenized stocks through Jupiter.",
        keywords: ["swap", "buy", "jupiter", "slippage", "quote"],
      },
      {
        slug: "staking",
        title: "$CANTLE & staking",
        description: "Stake $CANTLE on Streamflow for the buyback reward pool.",
        keywords: ["stake", "staking", "streamflow", "rewards", "cantle"],
      },
    ],
  },
  {
    group: "How it works",
    pages: [
      {
        slug: "rate-basis",
        title: "Rates on one basis",
        description:
          "Why Jupiter Lend's nominal rate is converted to APY before any comparison — and how.",
        keywords: ["apy", "nominal", "basis points", "compounding"],
      },
      {
        slug: "tokenized-stocks",
        title: "Tokenized stocks and issuers",
        description:
          "Real assets, issuer variants, real shares, multipliers, verification and Solana execution.",
        keywords: [
          "tokenized stocks",
          "issuers",
          "xstocks",
          "ondo",
          "backpack",
          "multiplier",
          "real shares",
        ],
      },
      {
        slug: "market-hours",
        title: "Market hours, pauses & stale prices",
        description:
          "Why prices pause, when a market is stale, and what Cantle does about it.",
        keywords: ["oracle", "fresh", "stale", "paused", "weekend"],
      },
      {
        slug: "health-liquidation",
        title: "Health & liquidation",
        description:
          "LTV vs the liquidation threshold, what health means, and how positions get liquidated.",
        keywords: ["ltv", "health", "liquidation", "threshold", "buffer"],
      },
      {
        slug: "non-custodial",
        title: "Non-custodial by design",
        description:
          "Positions stay native, every transaction is signed by you, and nothing ever moves on its own.",
        keywords: ["custody", "keys", "wallet", "sign", "refinance"],
      },
    ],
  },
  {
    group: "Resources",
    pages: [
      {
        slug: "fees",
        title: "Fees",
        description:
          "Cantle origination 0.10% and pool swap 0.20% at launch, venue fees, network fees.",
        keywords: ["fee", "origination", "swap fee", "venue fee", "cost"],
      },
      {
        slug: "token",
        title: "Token",
        description:
          "$CANTLE launches 22 December 2026 on Meteora DAMM v2 — no presale, no private round.",
        keywords: ["token", "cantle", "launch", "meteora", "damm", "supply"],
      },
      {
        slug: "buybacks",
        title: "Buybacks",
        description:
          "Weekly buybacks from fee revenue, burns and staker rewards.",
        keywords: ["buyback", "burn", "revenue", "treasury", "squads"],
      },
      {
        slug: "security",
        title: "Security",
        description: "Non-custodial design, audits and addresses.",
        keywords: ["security", "audit", "multisig", "custody"],
      },
      {
        slug: "compliance",
        title: "Compliance & restricted regions",
        description: "Blocked regions, issuer information, screening, terms.",
        keywords: ["region", "geo", "us", "sanctions", "terms"],
      },
      {
        slug: "risks",
        title: "Risk overview",
        description:
          "The short version of the risks, with the full list in Risk Disclosures.",
        keywords: ["risk", "liquidation", "oracle", "slippage"],
      },
      {
        slug: "glossary",
        title: "Glossary",
        description: "The words Cantle uses, defined plainly.",
        keywords: ["ltv", "apy", "utilisation", "oracle", "xstock", "venue"],
      },
      {
        slug: "faq",
        title: "FAQ",
        description: "Short answers to the common questions.",
        keywords: ["questions", "answers", "help"],
      },
    ],
  },
]

/** Flat ordered list of docs pages, for prev/next and search. */
export const DOCS_PAGES: readonly DocsPage[] = DOCS_GROUPS.flatMap(
  (g) => g.pages
)

export function docsPageBySlug(slug: string): DocsPage | undefined {
  return DOCS_PAGES.find((p) => p.slug === slug)
}

export function docsHref(slug: string): string {
  return slug === "overview" ? "/docs" : `/docs/${slug}`
}

/** Prev/next across the flattened registry, wrapping at the ends. */
export function docsPrevNext(slug: string): {
  prev?: DocsPage
  next?: DocsPage
} {
  const i = DOCS_PAGES.findIndex((p) => p.slug === slug)
  return {
    prev: i > 0 ? DOCS_PAGES[i - 1] : undefined,
    next: i >= 0 && i < DOCS_PAGES.length - 1 ? DOCS_PAGES[i + 1] : undefined,
  }
}
