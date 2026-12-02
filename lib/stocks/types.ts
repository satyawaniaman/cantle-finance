// Multi-issuer tokenized-stock contracts (solana-stocks design). Pure types.

export type IssuerId =
  | "xstocks"
  | "ondo"
  | "backpack"
  | "robinhood"
  | "coinbase"
  | "bstocks"
  | "shift"
export type ChainId = "solana" | "ethereum" | "base" | "bnb" | "robinhood"
export type AssetKind = "stock" | "etf" | "commodity" | "private"

export interface Issuer {
  id: IssuerId
  /** "Ondo Global Markets" */
  name: string
  /** "Ondo" */
  short: string
  legalEntity: string
  chains: readonly ChainId[]
  site: string
  docs: string
  /** Official list URL. */
  listSource: string
  logo: string
  /** Plain-language "What you hold" rows, each with a source and checkedAt. */
  facts: readonly IssuerFact[]
  /** Issuer-published exclusions, informational only; not used for geo-blocking. */
  blockedCountries: readonly string[]
}

export interface IssuerFact {
  key:
    | "holding"
    | "custody"
    | "insolvency"
    | "voting"
    | "dividends"
    | "fees"
    | "redemption"
    | "eligibility"
    | "transfers"
    | "hours"
  text: string
  source: string
  checkedAt: string
}

export interface RealAsset {
  /** "NVDA" — the canonical id, used in URLs. */
  ticker: string
  /** "NVIDIA Corporation" */
  name: string
  kind: AssetKind
  isin: string | null
  /** Fair value source. */
  pythFeedId: string | null
  logo: string
  links: { yahoo?: string; google?: string; sec?: string }
}

export type VariantStatus = "verified" | "unverified" | "delisted"
export type VariantReason =
  | "missing_data"
  | "fingerprint_mismatch"
  | "not_on_official_list"
  | "paused"
  | "no_route"
  | "stale_price"

export interface TokenVariant {
  /** `${issuer}:${chain}:${address}` */
  id: string
  /** → RealAsset */
  ticker: string
  issuer: IssuerId
  chain: ChainId
  /** Mint (Solana) or contract (EVM). */
  address: string
  /** "NVDAon" */
  symbol: string
  decimals: number
  /** null off Solana. */
  tokenProgram: "token" | "token-2022" | null
  status: VariantStatus
  reasons: readonly VariantReason[]
  /** fingerprint hashes program, decimals, mint/freeze/scaled-UI authorities. */
  proof: {
    listSource: string
    listedAt: string | null
    checkedAt: string
    fingerprint: string
  }
  /** Venues that accept this variant as collateral (from live registries). */
  lending: readonly ("kamino" | "jupiter")[]
  /** chain === "solana" && status === "verified" */
  executable: boolean
}

export interface VariantQuote {
  variantId: string
  /** Decimal string, effective now (pending applied when ts passed). */
  multiplier: string
  /** Jupiter price v3. */
  priceUsdPerToken: number | null
  /** priceUsdPerToken / multiplier */
  pricePerRealShareUsd: number | null
  /** vs fair value */
  premiumBps: number | null
  /** Jupiter token API liquidity. */
  depthUsd: number | null
  observedAt: string
  reasons: readonly VariantReason[]
}

export interface AssetSnapshot {
  ticker: string
  fairValueUsd: number | null
  fairValueAt: string | null
  marketSession: "regular" | "extended" | "closed" | null
  change24hPct: number | null
  variants: readonly VariantQuote[]
}
