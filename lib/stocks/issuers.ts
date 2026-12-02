// Canonical issuer records for tokenized stocks. Facts are display copy only:
// each row is deliberately narrow, cites its issuer/official source, and is
// never used as compliance enforcement.
import type { Issuer, IssuerId } from "@/lib/stocks/types"

const CHECKED_AT = "2026-12-01"

export const ISSUERS: readonly Issuer[] = [
  {
    id: "xstocks",
    name: "xStocks by Backed",
    short: "xStocks",
    legalEntity: "Backed Assets (JE) Limited",
    chains: ["solana", "ethereum", "base", "bnb"],
    site: "https://xstocks.fi",
    docs: "https://docs.xstocks.fi/docs/product-legal-overview",
    listSource: "https://api.xstocks.fi/api/v2/public/assets",
    logo: "/logos/issuers/xstocks.svg",
    facts: [
      {
        key: "holding",
        text: "An xStock is a tracker certificate providing economic exposure to the underlying equity; it is not direct equity ownership.",
        source: "https://docs.xstocks.fi/docs/product-legal-overview",
        checkedAt: CHECKED_AT,
      },
      {
        key: "custody",
        text: "xStocks are described as fully collateralized 1:1 by underlying equities held with regulated custodians in segregated accounts.",
        source: "https://docs.xstocks.fi/docs/product-legal-overview",
        checkedAt: CHECKED_AT,
      },
      {
        key: "voting",
        text: "xStocks do not confer shareholder voting rights.",
        source: "https://docs.xstocks.fi/docs/product-legal-overview",
        checkedAt: CHECKED_AT,
      },
      {
        key: "dividends",
        text: "Dividends and other corporate actions are reflected through reinvestment and the token multiplier; on Solana the adjusted balance is displayed through Scaled UI.",
        source: "https://docs.xstocks.fi/docs/frequently-asked-questions",
        checkedAt: CHECKED_AT,
      },
      {
        key: "redemption",
        text: "Eligible direct clients may issue or redeem through the issuer. Direct issuance/redemption has an issuer minimum; secondary-market token trades do not.",
        source: "https://docs.xstocks.fi/docs/frequently-asked-questions",
        checkedAt: CHECKED_AT,
      },
      {
        key: "eligibility",
        text: "Backed publishes prohibited and non-serviceable country lists; xStocks are not offered in the United States or other prohibited jurisdictions.",
        source:
          "https://assets.backed.fi/legal-documentation/restricted-countries",
        checkedAt: CHECKED_AT,
      },
      {
        key: "transfers",
        text: "xStocks are onchain tokens and can be self-custodied and transferred on supported networks, subject to the venue and issuer terms that apply to the user.",
        source: "https://support.kraken.com/articles/xstocks-faq",
        checkedAt: CHECKED_AT,
      },
      {
        key: "hours",
        text: "Issuer issuance/redemption windows and per-asset trading state are exposed in the xStocks asset API; secondary-market liquidity can differ.",
        source: "https://api.xstocks.fi/api/v2/public/assets",
        checkedAt: CHECKED_AT,
      },
    ],
    blockedCountries: [
      "United States",
      "Canada",
      "United Kingdom",
      "Australia",
    ],
  },
  {
    id: "ondo",
    name: "Ondo Global Markets",
    short: "Ondo",
    legalEntity: "Ondo Global Markets (BVI) Limited",
    chains: ["solana", "ethereum", "bnb", "robinhood"],
    site: "https://ondo.finance/ondo-stocks",
    docs: "https://docs.ondo.finance/ondo-stocks/legal-and-regulatory",
    listSource: "https://docs.ondo.finance/partner-docs/tokens",
    logo: "/logos/issuers/ondo.svg",
    facts: [
      {
        key: "holding",
        text: "An Ondo tokenized stock is a structured note: a debt instrument providing economic exposure rather than direct ownership of the underlying security.",
        source: "https://docs.ondo.finance/ondo-stocks/legal-and-regulatory",
        checkedAt: CHECKED_AT,
      },
      {
        key: "custody",
        text: "Ondo says the tokens are fully backed on a 1:1 basis plus a buffer by underlying securities held through a regulated custodial broker-dealer, with a security interest for tokenholders.",
        source: "https://docs.ondo.finance/ondo-stocks/legal-and-regulatory",
        checkedAt: CHECKED_AT,
      },
      {
        key: "voting",
        text: "Holders do not receive shareholder voting, information, or other shareholder rights from the issuer of the underlying securities.",
        source: "https://docs.ondo.finance/ondo-stocks/legal-and-regulatory",
        checkedAt: CHECKED_AT,
      },
      {
        key: "dividends",
        text: "The tokens are designed to reflect economic exposure including dividends, less applicable withholding taxes and corporate-action adjustments.",
        source: "https://docs.ondo.finance/ondo-stocks/important-notes",
        checkedAt: CHECKED_AT,
      },
      {
        key: "redemption",
        text: "Ondo describes platform investment and redemption minimums of $1, subject to eligibility, payment-rail availability, and the governing terms.",
        source: "https://docs.ondo.finance/ondo-stocks/investing-and-redeeming",
        checkedAt: CHECKED_AT,
      },
      {
        key: "eligibility",
        text: "Ondo prohibits subscribers, acquirers, and redeemers from its published prohibited jurisdictions and persons list.",
        source: "https://docs.ondo.finance/ondo-stocks/eligibility",
        checkedAt: CHECKED_AT,
      },
      {
        key: "hours",
        text: "Minting and redemption happen during market hours, while RFQ liquidity can remain available outside those hours for some tokens.",
        source: "https://docs.ondo.finance/ondo-stocks/investing-and-redeeming",
        checkedAt: CHECKED_AT,
      },
    ],
    blockedCountries: [
      "Afghanistan",
      "Belarus",
      "Canada",
      "Cuba",
      "Iran",
      "Libya",
      "Myanmar",
      "North Korea",
      "Russia",
      "Somalia",
      "South Sudan",
      "Sudan",
      "Syria",
      "United States",
      "Venezuela",
    ],
  },
  {
    id: "backpack",
    name: "Backpack Securities",
    short: "Backpack",
    legalEntity: "Trek Nexus Markets Ltd",
    chains: ["solana"],
    site: "https://backpack.exchange",
    docs: "https://support.backpack.exchange/backpack-securities/tokenized-securities",
    listSource: "https://backpack.exchange/tokenized-stocks/assets",
    logo: "/logos/issuers/backpack.svg",
    facts: [
      {
        key: "holding",
        text: "Backpack describes tokenized securities as self-custodied Solana tokens connected to, but distinct from, traditional security entitlements held through brokerage infrastructure.",
        source:
          "https://support.backpack.exchange/backpack-securities/tokenized-securities",
        checkedAt: CHECKED_AT,
      },
      {
        key: "redemption",
        text: "Backpack describes a two-way conversion flow in which tokenized securities can be deposited back through Backpack Securities and converted into the corresponding security entitlement, subject to eligibility and account requirements.",
        source:
          "https://support.backpack.exchange/backpack-securities/tokenized-securities",
        checkedAt: CHECKED_AT,
      },
      {
        key: "dividends",
        text: "Backpack tokenized stocks reinvest dividends through an ex-dividend-date rebase: the token count stays fixed while the multiplier increases the shares represented per token.",
        source:
          "https://support.backpack.exchange/backpack-securities/corporate-actions",
        checkedAt: CHECKED_AT,
      },
      {
        key: "voting",
        text: "Voting support for certain securities is described as still being worked on and not yet active; availability may depend on issuer arrangements, regulation, and operations.",
        source:
          "https://support.backpack.exchange/backpack-securities/real-ownership-and-legal-framework",
        checkedAt: CHECKED_AT,
      },
      {
        key: "transfers",
        text: "Backpack markets the tokenized form as supporting wallet-to-wallet transfers, 24/7 trading, and DeFi compatibility on Solana.",
        source:
          "https://support.backpack.exchange/backpack-securities/tokenized-securities",
        checkedAt: CHECKED_AT,
      },
      {
        key: "eligibility",
        text: "Conversion, minting, and redemption are account-based issuer services and are limited to users and regions Backpack supports; secondary-market transfers remain subject to token and venue rules.",
        source:
          "https://support.backpack.exchange/legal/general-legal/user-agreement",
        checkedAt: CHECKED_AT,
      },
    ],
    blockedCountries: [
      "United States",
      "United Kingdom",
      "United Arab Emirates",
      "Japan",
    ],
  },
  {
    id: "robinhood",
    name: "Robinhood Stock Tokens",
    short: "Robinhood",
    legalEntity: "Robinhood Assets (Jersey) Limited",
    chains: ["robinhood"],
    site: "https://robinhood.com",
    docs: "https://docs.robinhood.com/chain/stock-tokens/",
    listSource: "https://api.robinhood.com/rhj/assets",
    logo: "/logos/issuers/robinhood.png",
    facts: [
      {
        key: "holding",
        text: "Robinhood Stock Tokens are tokenised debt securities providing economic exposure to underlying securities without legal or beneficial rights in those underlying securities.",
        source: "https://docs.robinhood.com/chain/stock-tokens/",
        checkedAt: CHECKED_AT,
      },
      {
        key: "dividends",
        text: "Dividends and splits are managed through an onchain multiplier that changes the shares-per-token ratio while raw token balances remain static.",
        source: "https://docs.robinhood.com/chain/stock-tokens/",
        checkedAt: CHECKED_AT,
      },
      {
        key: "redemption",
        text: "Direct minting and burning with the issuer are limited to Authorized Participants or market makers with KYB onboarding; regular holders use secondary markets.",
        source: "https://docs.robinhood.com/chain/building-with-stock-tokens/",
        checkedAt: CHECKED_AT,
      },
      {
        key: "hours",
        text: "The primary tokenization window is Monday 02:00 to Saturday 02:00 CET/CEST, subject to daylight-saving schedules; onchain secondary trading can continue outside it.",
        source: "https://docs.robinhood.com/chain/stock-tokens/",
        checkedAt: CHECKED_AT,
      },
      {
        key: "transfers",
        text: "Stock Tokens are ERC-20 tokens on Robinhood Chain and can be held, transferred, and composed into onchain applications.",
        source: "https://docs.robinhood.com/chain/stock-tokens/",
        checkedAt: CHECKED_AT,
      },
    ],
    blockedCountries: [
      "United States",
      "Canada",
      "United Kingdom",
      "Switzerland",
      "United Arab Emirates",
    ],
  },
  {
    id: "coinbase",
    name: "Coinbase Tokenized Stocks",
    short: "Coinbase",
    legalEntity: "Coinbase Onchain SPV Ltd",
    chains: ["base"],
    site: "https://www.coinbase.com/tokenize",
    docs: "https://www.coinbase.com/tokenize",
    listSource: "https://www.coinbase.com/tokenize",
    logo: "/logos/issuers/coinbase.svg",
    facts: [
      {
        key: "holding",
        text: "Coinbase tokenized-stock prospectuses describe certificates representing beneficial interests in deposited property, not direct investments in the underlying shares.",
        source:
          "https://assets.ctfassets.net/o10es7wu5gm1/6t7LV7NUfghwRYjZpReFYH/6e08881544b683a4c886aaa809c2d51a/Coinbase_Onchain_SPV_Ltd_-_Prospectus__AAPL__-_FSRA_VERSION.pdf",
        checkedAt: CHECKED_AT,
      },
      {
        key: "custody",
        text: "Coinbase describes the tokens as backed 1:1 by shares held in regulated custody.",
        source: "https://www.base.org/stocks",
        checkedAt: CHECKED_AT,
      },
      {
        key: "dividends",
        text: "Dividends and splits are reflected through an onchain multiplier rather than by changing the raw token balance.",
        source: "https://www.coinbase.com/tokenize",
        checkedAt: CHECKED_AT,
      },
      {
        key: "voting",
        text: "Direct voting rights in the underlying are restricted; the prospectus limits any voting instruction mechanics to vested holders, subject to law and operational limits.",
        source:
          "https://assets.ctfassets.net/o10es7wu5gm1/6t7LV7NUfghwRYjZpReFYH/6e08881544b683a4c886aaa809c2d51a/Coinbase_Onchain_SPV_Ltd_-_Prospectus__AAPL__-_FSRA_VERSION.pdf",
        checkedAt: CHECKED_AT,
      },
      {
        key: "redemption",
        text: "Primary minting and redemption are limited to KYC-onboarded institutional partners and Authorized Participants.",
        source: "https://www.coinbase.com/tokenize",
        checkedAt: CHECKED_AT,
      },
      {
        key: "eligibility",
        text: "Coinbase Tokenized Stocks are offered under Regulation S and are unavailable in the United States and other restricted jurisdictions.",
        source: "https://www.coinbase.com/tokenize",
        checkedAt: CHECKED_AT,
      },
    ],
    blockedCountries: ["United States"],
  },
  {
    id: "bstocks",
    name: "bStocks",
    short: "bStocks",
    legalEntity: "BTech Holdings Limited",
    chains: ["bnb"],
    site: "https://www.bstocks.finance/en/",
    docs: "https://www.binance.com/en/support/faq/detail/f0c03cd6509a4085b4cce1636f16be38",
    listSource: "https://www.bstocks.finance/en/",
    logo: "/logos/issuers/bstocks.svg",
    facts: [
      {
        key: "holding",
        text: "bStocks are tokenized certificates intended to confer contractual rights against the issuer in respect of corresponding underlying shares; they are not direct share ownership.",
        source:
          "https://www.binance.com/en/support/faq/detail/f0c03cd6509a4085b4cce1636f16be38",
        checkedAt: CHECKED_AT,
      },
      {
        key: "custody",
        text: "Each bStock is described as backed 1:1 by the corresponding share held through regulated custody arrangements, with proof-of-collateral reporting.",
        source: "https://www.bstocks.finance/en/",
        checkedAt: CHECKED_AT,
      },
      {
        key: "voting",
        text: "Holders do not receive direct voting rights, direct dividend rights, inspection rights, corporate communications, or other rights of the underlying shareholder.",
        source:
          "https://www.binance.com/en/support/faq/detail/f0c03cd6509a4085b4cce1636f16be38",
        checkedAt: CHECKED_AT,
      },
      {
        key: "dividends",
        text: "Economic benefits such as dividends are handled through the product structure rather than paid as direct shareholder distributions.",
        source:
          "https://www.binance.com/en/academy/articles/what-are-bstocks-a-guide-to-tokenized-stocks-on-binance",
        checkedAt: CHECKED_AT,
      },
      {
        key: "redemption",
        text: "Eligible users can convert between bStocks and corresponding shares at a 1:1 ratio, subject to applicable law, eligibility, operational pauses, fees, taxes, and the governing documents.",
        source:
          "https://www.binance.com/en/academy/articles/what-are-bstocks-a-guide-to-tokenized-stocks-on-binance",
        checkedAt: CHECKED_AT,
      },
      {
        key: "transfers",
        text: "bStocks are BEP-20 tokens on BNB Smart Chain and can be withdrawn to compatible self-custody wallets.",
        source:
          "https://www.binance.com/en/academy/articles/what-are-bstocks-a-guide-to-tokenized-stocks-on-binance",
        checkedAt: CHECKED_AT,
      },
      {
        key: "eligibility",
        text: "bStocks are offered under an ADGM-approved prospectus and only to eligible users in supported jurisdictions.",
        source:
          "https://www.binance.com/en/support/faq/detail/f0c03cd6509a4085b4cce1636f16be38",
        checkedAt: CHECKED_AT,
      },
    ],
    blockedCountries: [],
  },
  {
    id: "shift",
    name: "SHIFT RWA",
    short: "Shift",
    legalEntity: "SHIFT DAO LLC",
    chains: ["solana"],
    site: "https://www.shiftrwa.xyz",
    docs: "https://shiftrwa.gitbook.io/shift_education/",
    listSource:
      "https://shiftrwa.gitbook.io/shift_education/tokenized-stocks-trade",
    logo: "/logos/issuers/shift.svg",
    facts: [
      {
        key: "holding",
        text: "SHIFT describes Series Tokens as tokenized series interests whose value tracks assets held for the relevant series; they do not make the holder a direct owner of the underlying asset.",
        source:
          "https://shiftrwa.gitbook.io/shift_education/tokenized-stocks-trade",
        checkedAt: CHECKED_AT,
      },
      {
        key: "custody",
        text: "SHIFT's leveraged Series Token documentation says positions are backed 1:1 by leveraged or inverse ETFs held in regulated custody.",
        source:
          "https://shiftrwa.gitbook.io/shift_education/tokenized-stocks-trade",
        checkedAt: CHECKED_AT,
      },
      {
        key: "redemption",
        text: "SHIFT documents exiting a position by selling the Series Token on Jupiter or another Solana DEX; no issuer claim window is described for that secondary-market exit.",
        source:
          "https://shiftrwa.gitbook.io/shift_education/shift_learn-2/tokenized-stocks-exiting-a-position",
        checkedAt: CHECKED_AT,
      },
      {
        key: "hours",
        text: "SHIFT describes secondary trading as 24/7 RFQ liquidity, with spreads varying across the trading week.",
        source:
          "https://shiftrwa.gitbook.io/shift_education/shift_learn-2/tokenized-stocks-exiting-a-position",
        checkedAt: CHECKED_AT,
      },
      {
        key: "eligibility",
        text: "Series Tokens are not registered under the US Securities Act and are not offered where they cannot lawfully be offered; eligibility restrictions apply.",
        source: "https://www.shiftrwa.xyz/trade",
        checkedAt: CHECKED_AT,
      },
    ],
    blockedCountries: ["United States", "United Kingdom"],
  },
]

export function issuerById(id: IssuerId): Issuer | null {
  return ISSUERS.find((issuer) => issuer.id === id) ?? null
}

/** Minimal record for a future issuer discovered by registry sync. Empty
 * facts mean “not reviewed yet”; empty logo means initials fallback. */
export function minimalIssuer(id: string, name = id): Issuer {
  return {
    id: id as IssuerId,
    name,
    short: name,
    legalEntity: "",
    chains: ["solana"],
    site: "",
    docs: "",
    listSource: "",
    logo: "",
    facts: [],
    blockedCountries: [],
  }
}
