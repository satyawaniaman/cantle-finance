# Design: solana-stocks (multi-issuer tokenized stocks, Solana execution)

Status: plan, 2026-12-01. Research: `.kiro/specs/cantle-app/handoffs/anystock-ux-research.md`.

## Locked product decisions (2026-12-01)

These decisions supersede any conflicting text below:

1. **Best-shares auto-select.** Cantle automatically selects the verified
   Solana variant yielding the most real shares after price impact and fees.
   The user can override the issuer/variant. The exact issuer, chain, symbol
   and mint are always visible, and the build uses the exact variant shown;
   there is never a silent issuer substitution at build time.
2. **No geographic blocking.** Cantle is wallet-based and does not geo-block
   countries or issuers. Compliance controls become configurable rather than
   deleted: wallet sanctions screening, terms/risk disclosure, issuer
   eligibility links and server-side transaction controls remain. Issuer
   jurisdiction information is displayed as risk/eligibility information, not
   used to block secondary-market swaps.
3. **Swap fee mint.** For stock buys the platform fee is collected in the
   input mint (normally USDC or SOL). For stock sells it is collected in the
   output mint (also normally USDC or SOL). Wave 0 verifies the input-fee
   path with a live Metis build.
4. **Jupiter Data API primary.** Jupiter Data API (`https://datapi.jup.ag`)
   is the primary fair-value and stock market-data source. Issuer official
   lists and on-chain reads remain provenance/verification; Pyth is an
   optional fallback/cross-check, not a launch dependency.
5. **All tokenized assets.** The launch catalog targets every real asset
   with at least one verified token variant, not a 44-asset Anystock-sized
   subset. Current Jupiter data exposes about 1,729 real-asset rows, 549
   assets with variants and 732 Solana variants across Backpack, Ondo,
   xStocks and Shift. Registry sync must therefore be generated/data-driven,
   not hand-curated.

## Goal

Cantle treats a tokenized stock as **one real asset with many issuer × chain
token variants**, the way Anystock does. At launch:

- **Registry and UX are complete for every supported issuer and chain**:
  at minimum Backpack Securities, Ondo Global Markets, xStocks (Backed),
  Robinhood, Coinbase and bStocks (BTech), plus additional Solana-executable
  issuers surfaced by Jupiter's stock registry (currently Shift) when they
  pass verification.
- **Execution is Solana only**, at parity across every verified Solana
  issuer in the registry (currently xStocks, Ondo, Backpack and Shift).
  Every verified Solana variant can be quoted, compared and bought or sold
  through Jupiter Metis when a route exists; illiquid/unroutable variants
  show explicit reasons instead of pretending liquidity.
- Variants on Ethereum, Base, BNB and Robinhood Chain are listed with issuer,
  chain, contract, explorer link and proof, and are marked "Solana only for
  now". No EVM wallet, signing, price read, or bridge in this spec.

Lending is unchanged: Kamino and Jupiter Lend list what they list (today,
xStocks only). The registry tags each variant with the venues that accept it.

## Facts verified on 2026-12-01 (live)

| | xStocks NVDAx | Ondo NVDAon | Backpack NVDA |
|---|---|---|---|
| Mint | `Xsc9qv…zoB` | `gEGtLT…ondo` | `NVDAVu…xNjv` |
| Program | Token-2022 | Token-2022 | Token-2022 |
| Decimals | 8 | 9 | 6 |
| ScaledUiAmount multiplier | 1.000918 → 1.001701 pending (effective ts) | 1.001715 | 1 |
| Other extensions | permanentDelegate, pausable, transferHook (no program), defaultAccountState=initialized, confidential | same family | same family |
| Jupiter token tags | verified, xstocks | verified, ondo | verified, backpack |
| Jupiter liquidity | ~$3.0M | ~$2.4K | ~$1.6M |
| $10 USDC quote | Phoenix→Meteora, 0 impact | Manifest, 8.8% impact | Raydium CLMM, ~0 impact |

Consequences:

1. **Shares ≠ tokens.** Real shares = `atomic / 10^decimals × multiplier`.
   The multiplier changes (dividends, splits) and can have a pending value
   with an effective timestamp. Cantle today shows raw token amounts
   everywhere (`lib/solana/balances.server.ts` ignores ScaledUiAmount) — that
   is a display bug for xStocks already.
2. **Decimals differ per issuer.** No code may assume 8.
3. **Liquidity differs 1000×.** Ranking routes by real shares received is
   the core feature, not a nicety (Ondo at $10 was ~12% over fair value).
4. **Impostors are everywhere** (dozens of "NVDA"/"AAPLon" pump mints). Mints
   come only from the committed registry. Users never paste a mint.

## Product rules (new, go into `product.md`)

- **Best-shares auto-select, manual override.** Cantle ranks every verified
  Solana variant by real shares received and selects the best one by default.
  The user can pin another issuer/variant. The CTA names the exact token:
  "Buy 0.0638 NVDA · xStocks". No silent issuer switch at build time; if the
  selected variant's fresh quote is worse than the reviewed one beyond
  slippage, the build fails or asks for review, it does not reroute.
- **Verified-only.** A variant is counted, quoted or routed only when it is on
  the issuer's official list *and* its on-chain fingerprint matches. Anything
  else is shown under "Not quoted right now" with a reason, never routed.
- **No stale numbers.** Missing or stale data renders `—` plus the reason.
- **Fair value is the headline.** The asset page price is "fair value of one
  real share", never a token's price.

## Data model (`lib/stocks/types.ts`, pure)

```ts
export type IssuerId = "xstocks" | "ondo" | "backpack" | "robinhood" | "coinbase" | "bstocks" | "shift"
export type ChainId = "solana" | "ethereum" | "base" | "bnb" | "robinhood"
export type AssetKind = "stock" | "etf" | "commodity" | "private"

export interface Issuer {
  id: IssuerId
  name: string               // "Ondo Global Markets"
  short: string              // "Ondo"
  legalEntity: string
  chains: readonly ChainId[]
  site: string; docs: string; listSource: string   // official list URL
  logo: string
  /** Plain-language "What you hold" rows, each with a source and checkedAt. */
  facts: readonly IssuerFact[]
  /** Issuer-published exclusions, informational only; not used for geo-blocking. */
  blockedCountries: readonly string[]
}
export interface IssuerFact {
  key: "holding" | "custody" | "insolvency" | "voting" | "dividends" | "fees"
     | "redemption" | "eligibility" | "transfers" | "hours"
  text: string; source: string; checkedAt: string
}
export interface RealAsset {
  ticker: string             // "NVDA" — the canonical id, used in URLs
  name: string               // "NVIDIA Corporation"
  kind: AssetKind
  isin: string | null
  pythFeedId: string | null  // fair value source
  logo: string
  links: { yahoo?: string; google?: string; sec?: string }
}
export type VariantStatus = "verified" | "unverified" | "delisted"
export type VariantReason = "missing_data" | "fingerprint_mismatch"
  | "not_on_official_list" | "paused" | "no_route" | "stale_price"
export interface TokenVariant {
  id: string                 // `${issuer}:${chain}:${address}`
  ticker: string             // → RealAsset
  issuer: IssuerId
  chain: ChainId
  address: string            // mint (Solana) or contract (EVM)
  symbol: string             // "NVDAon"
  decimals: number
  tokenProgram: "token" | "token-2022" | null   // null off Solana
  status: VariantStatus
  reasons: readonly VariantReason[]
  proof: { listSource: string; listedAt: string | null; checkedAt: string;
           fingerprint: string }   // hash of program, decimals, mint/freeze/scaled-UI authorities
  /** Venues that accept this variant as collateral (from live registries). */
  lending: readonly ("kamino" | "jupiter")[]
  executable: boolean        // chain === "solana" && status === "verified"
}
```

Live, per Solana variant (server, cached 30 s):

```ts
export interface VariantQuote {
  variantId: string
  multiplier: string         // decimal string, effective now (pending applied when ts passed)
  priceUsdPerToken: number | null      // Jupiter price v3
  pricePerRealShareUsd: number | null  // priceUsdPerToken / multiplier
  premiumBps: number | null            // vs fair value
  depthUsd: number | null              // Jupiter token API liquidity
  observedAt: string
  reasons: readonly VariantReason[]
}
export interface AssetSnapshot {
  ticker: string
  fairValueUsd: number | null; fairValueAt: string | null
  marketSession: "regular" | "extended" | "closed" | null
  change24hPct: number | null
  variants: readonly VariantQuote[]
}
```

Money math stays exact: multiplier is parsed into a bigint scaled 1e18
(`lib/stocks/shares.ts`); shares for display come from bigint math; floats are
display only (`solana-tx-rules.md`).

## Data sources

| Data | Source | Notes |
|---|---|---|
| Variant list | Each issuer's official list plus Jupiter RWA/token data as cross-check (Wave 0 pins the exact URL/API per issuer) | Committed as `lib/stocks/registry.data.ts`, regenerated by `bun run stocks:sync`, never fetched at request time |
| Cross-check | Jupiter token API tags (`xstocks`, `ondo`, `backpack` + `verified`), on-chain mint read | Mismatch → `fingerprint_mismatch`, not routed |
| Multiplier | Mint account ScaledUiAmountConfig (live) | Honour `newMultiplierEffectiveTimestamp` |
| Token price | Jupiter price v3 (already used, `lib/jupiter/api.server.ts`) | |
| Fair value and stock market data | Jupiter Data API (`datapi.jup.ag`) primary | `/v1/rwas`, `/v1/rwas/{ticker}`, `/v2/assets/stocks/24h`; session-aware; stale → `—` |
| Depth | Jupiter token API `liquidity` | Display; ranking uses real quotes |
| Route | Jupiter Metis `/quote` per variant | Only Metis (product.md). Multi-aggregator (DFlow/Titan/OKX) is out of scope |

`bun run check:stocks` (live check, like `check:kamino`) fails on any drift:
new/removed official-list entries, fingerprint change, decimals/program change,
lost Jupiter `verified` tag.

## Compatibility boundary

`lib/jupiter/xstocks.ts` stays as the lending-facing view: `XSTOCKS` becomes
"the variants a lending venue accepts", derived from the registry, with the
same exported names and shapes. Kamino/Jupiter Lend builders, `limit.ts`,
health math and the reserves registries are **not** touched. `LaunchTicker`
widens from a literal union to `string` only if a consumer needs it (analytics
event props).

## Compliance

Product decision: **no geographic blocking**. Cantle is wallet-based and does
not use country or issuer geo rules to hide or refuse secondary-market stock
swaps. This matches the wallet-native product direction and Jupiter's public
stance that trading on Jupiter itself does not require KYC, while issuer
terms still apply.

Required posture:

- Keep the compliance pipeline configurable; do not rip it out. Geo/issuer
  restriction sets are empty for stock swapping, but the machinery remains
  available if policy changes.
- Wallet sanctions screening still runs server-side before every transaction
  build. This is distinct from country geo-blocking.
- Terms and risk copy state that Cantle routes secondary-market swaps only,
  does not issue or redeem tokenized stocks, does not determine user
  eligibility, and that issuer terms may restrict holding or redemption.
- Issuer pages and asset variant rows link to issuer eligibility/redemption
  terms. This information is disclosure, not a block.
- Existing xStock lending behaviour is re-evaluated in Wave 0: either the
  same unrestricted policy applies there too, or the lending-only restriction
  is explicitly documented as a venue constraint. No silent inconsistency.

## Fees

Today the swap platform fee is charged in the output mint (treasury ATA per
mint). With hundreds of Solana stock mints that would mean hundreds of
Token-2022 treasury ATAs. Locked decision: for stock **buys** charge the fee
in the input mint (normally USDC/SOL — ATAs already exist); for stock
**sells** charge it in the output mint (also normally USDC/SOL). Wave 0
verifies the input-mint `feeAccount` path with a live Metis quote/build. If
Jupiter rejects it, the fallback is per-mint treasury ATAs created by the
user (ops script builds them unsigned). `mintFeeBlockers` must pass for every
stock mint either way.

## UX surfaces

Built in Cantle's existing design system (`design.md`), not Anystock's palette.

| Route | Content | Disconnected | Connected |
|---|---|---|---|
| `/stocks` | Search (⌘K), chain + issuer filters (labelled, not icon-only), table of real assets: name/ticker, variant cluster "6 on 4", 7d spark, 24h, fair value | Full | Adds "You hold" badge on held assets |
| `/stocks/[ticker]` | Fair-value header + session, chart, sticky trade card, "Every token" table (issuer, chain, per real share, vs fair value, depth, explorer/copy), "Not quoted right now" expander with reasons, ISIN + links | Trade card editable, CTA "Connect wallet to buy NVDA" | Balances, ranked routes, CTA names variant |
| `/issuers` | Six issuer cards: description, assets, tokens, chains | Full | Same |
| `/issuers/[id]` | Header + links, stats, "What you hold" facts with checked date + source, asset table sorted by depth, "Priced now" filter | Full | Same |
| `/swap` | Variant-aware token picker (asset → variant rows with issuer, chain, mint, check), routes panel when output is a stock | Form editable, routes panel shows connect empty state | Ranked routes, refresh countdown, "Most shares" label |
| Account panel | Stock holdings in **real shares** + token amount, grouped by asset, variant rows | n/a | Loading → skeleton rows; empty → "No stocks yet" + Buy |

Loading rules (from research):
- Shape-matched skeletons for every async block; the form stays live while
  quotes load; quote rows skeleton, not spinners.
- Real values render statically; any odometer/number motion is an enhancement
  that respects `prefers-reduced-motion` and never hides a value if rAF is
  paused.
- No fake zeros before connect; personal data appears only after connect.
- Freshness on every number block: quote age + next refresh, price time,
  official list checked date, portfolio updated time.

## Out of scope

EVM/Robinhood Chain wallets, signing, prices or execution; bridges; non-Metis
aggregators; new lending venues; mint/redeem with issuers; pre-IPO assets on
chains Cantle cannot execute (they appear only if a Solana variant exists).
