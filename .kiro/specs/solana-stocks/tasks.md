# Implementation plan: solana-stocks

Design: `.kiro/specs/solana-stocks/design.md`. Paths are relative to `seeker/`
unless they start with `.kiro/`. Handoffs go to
`.kiro/specs/solana-stocks/handoffs/<task-id>.md`.

- Branch `foundation`. No new dependencies in this spec (Jupiter Data API is
  plain `fetch`). Only card 1.1 touches `package.json` (scripts only).
- Locked user decisions: best-shares auto-select with manual override; no
  geographic blocking (wallet sanctions screening remains); stock-buy fees in
  the input mint; Jupiter Data API primary; all tokenized assets with at
  least one verified variant.
- Done_Gate per card: `bun run typecheck`, `bun run lint`, `bun run format`.
  `bun test` is required for 1.3, 1.4, 2.1, 2.2, 2.3, 4.3 (decimal/share math,
  compliance, tx build). Planner checkpoints add `format:check` and
  `bun run build`.
- Agents never sign or send. Simulation only (`sim:launch`).

## Wave 0 — sources, decisions, contracts (gate: user sign-off)

- [x] 0.1 Source and legal pinning (research, no app code)
  - For each issuer in scope: the official list URL/API, its format, how a
    token is proven to be theirs (mint authority / scaled-UI authority /
    vanity suffix), and the Solana mint source for Backpack, Ondo, xStocks
    and Shift.
  - From each issuer's terms/docs: eligibility, redemption, trading-hours and
    corporate-action links to display. These are disclosure inputs, not
    geo-blocking inputs.
  - Jupiter Data API coverage and contract: `/v1/rwas`, `/v1/rwas/{ticker}`,
    `/v2/assets/stocks/24h`, pagination, schema stability, rate limits,
    authentication requirements, update cadence and market-session semantics.
  - Confirm Metis ExactIn accepts an input-mint `feeAccount` with a live
    quote/build; if not, record the per-mint treasury ATA fallback and its
    rent cost.
  - Owned: `.kiro/specs/solana-stocks/sources.md`
  - Acceptance: every row has a source URL and a checked date. The fee path,
    Jupiter Data API contract and catalog scale are signed off before Wave 1.

- [x] 0.2 Steering and shared contracts (Planner)
  - `product.md`: the four rules in design.md "Product rules"; launch scope
    "Solana execution, all-issuer registry".
  - `protocols.md`: a "Tokenized stocks" section (Token-2022 ScaledUiAmount,
    per-issuer decimals, verified-only, registry is the only mint source).
  - `design.md`: stock surfaces and the loading/connection rules.
  - `lib/stocks/types.ts` exactly as design.md "Data model". Pure.
  - `lib/stocks/ids.ts`: `variantId(issuer, chain, address)`,
    `parseVariantId(id)`, `isSolanaVariant(v)`. Pure.
  - Owned: `.kiro/steering/product.md`, `.kiro/steering/protocols.md`,
    `.kiro/steering/design.md`, `lib/stocks/types.ts`, `lib/stocks/ids.ts`
  - _Blocks everything below._

## Wave 1 — registry, math, compliance, fair value

- [x] 1.1 Registry sync, data and live check        Depends on: 0.1, 0.2
  - `scripts/stocks-registry-sync.mts`: reads the official lists (0.1),
    cross-checks Solana mints against the Jupiter token API (`verified` +
    issuer tag) and the mint account (program, decimals, authorities,
    ScaledUiAmount authority), computes `proof.fingerprint`, writes
    `lib/stocks/registry.data.ts`. Unverifiable entries are written with
    `status: "unverified"` and reasons, never dropped silently.
  - `scripts/stocks-registry-check.mts`: exits non-zero on any drift.
  - `lib/stocks/registry.ts`: `ASSETS`, `VARIANTS`, `assetByTicker`,
    `variantById`, `variantByMint`, `variantsFor(ticker)`,
    `executableVariants()`, `issuerCoverage(ticker)`.
  - `lib/stocks/registry.test.ts`: unique ids and mints; every executable
    variant is Solana + verified + token-2022 with decimals from chain; every
    variant's ticker exists; current 10 xStocks mints are present unchanged;
    every asset has at least one variant (zero-variant Jupiter rows are not
    written to the launch registry).
  - Asset icons come from Jupiter Data API URLs with initials fallback; no
    500+ hand-downloaded logo files.
  - `package.json`: `stocks:sync`, `check:stocks` scripts only.
  - Owned: the files above, `package.json`

- [x] 1.2 Issuer records                              Depends on: 0.1, 0.2
  - `lib/stocks/issuers.ts`: base `Issuer` records for xStocks, Ondo,
    Backpack, Robinhood, Coinbase, bStocks and Shift, with `facts` (each
    with source + checkedAt) from 0.1. `blockedCountries` is informational
    copy data only and does not come from compliance enforcement code.
  - Generated registry sync may add future Solana issuers with a minimal
    record; missing facts render as "not reviewed yet", never invented copy.
  - Issuer logos `public/logos/issuers/*` for known issuers, initials
    fallback for generated future issuers.
  - Owned: `lib/stocks/issuers.ts`, `public/logos/issuers/**`

- [x] 1.3 Share math                                  Depends on: 0.2
  - `lib/stocks/shares.ts`: `parseMultiplier(s): bigint` (1e18 scale,
    rejects NaN/negative/>1e6), `effectiveMultiplier(cfg, nowSec)` (applies
    the pending value once its timestamp passes), `atomicToShares(atomic,
    decimals, mult): bigint` (1e18 shares), `formatShares`,
    `rankBySharesOut(quotes)`, `pricePerRealShare(priceUsd, mult)`,
    `premiumBps(perShare, fair)`.
  - `lib/stocks/shares.test.ts`: decimals 6/8/9, multiplier 1 and 1.0017,
    pending-timestamp boundary, ranking ties, rounding never overstates.
  - Owned: `lib/stocks/shares.ts`, `lib/stocks/shares.test.ts`

- [x] 1.4 Compliance posture and disclosures           Depends on: 0.1, 0.2
  - `lib/compliance/issuer-policy.ts` (zero imports, proxy-safe): issuer
    policy types, an empty default restriction set for secondary-market
    swaps, and helpers that keep the policy configurable.
  - `geo.ts`/`pipeline.ts`: remove stock-swap country/issuer blocking while
    preserving wallet sanctions screening, terms checks, rate limits and the
    ability to re-enable restrictions later. Decide and document the lending
    policy explicitly in Wave 0.
  - `terms.ts` + `terms-gate.tsx`: replace per-country/issuer blocking copy
    with user responsibility for issuer eligibility/redemption terms.
  - Tests: sanctions path unchanged, missing country allowed, stock mints not
    refused because of geography, existing non-stock safety controls intact.
  - Owned: `lib/compliance/issuer-policy.ts`, `lib/compliance/geo.ts`,
    `lib/compliance/geo.test.ts`, `lib/compliance/pipeline.ts`,
    `lib/compliance/pipeline.test.ts`, `lib/compliance/terms.ts`,
    `components/compliance/terms-gate.tsx`, `hooks/use-terms.ts`

- [x] 1.5 Jupiter stock market data                   Depends on: 0.1, 0.2
  - `lib/stocks/jupiter-data.server.ts`: plain-fetch Jupiter Data API client
    for `/v1/rwas`, `/v1/rwas/{ticker}` and `/v2/assets/stocks/24h`; zod
    schemas, pagination, cache, timeout, redacted errors.
  - `lib/stocks/fair-value.server.ts`: adapter exposing fair value, market
    session, token liquidity/price, execution kind and redemption metadata
    from Jupiter Data API; stale or missing → `null` with a reason.
  - `lib/stocks/fair-value.test.ts` with recorded fixtures, including RFQ
    Ondo rows, closed-market rows and missing/stale data.
  - Owned: those files plus `lib/stocks/__fixtures__/jupiter-rwas-*.json`

## Wave 2 — server read layer and Solana execution plumbing

- [x] 2.1 Snapshots API                               Depends on: 1.1, 1.3, 1.5
  - `lib/stocks/snapshot.server.ts`: one batched `getMultipleAccounts` for
    every executable mint (multiplier, paused), Jupiter price v3 and token
    API liquidity, fair value, premium, reasons. 30 s cache.
  - `lib/jupiter/api.server.ts`: add `fetchTokenLiquidity(mints)`.
  - `lib/stocks/dto.ts` (+ test): bigint-free DTOs and zod schemas.
  - `app/api/stocks/route.ts` (index: all assets, coverage, fair value, 24h,
    7d spark) and `app/api/stocks/[ticker]/route.ts` (one asset, every
    variant incl. non-Solana with `executable: false`).
  - `hooks/use-stocks.ts`: `useStocks()`, `useStock(ticker)`.
  - Read routes use `withCompliance("read")`; all variants are still listed;
    issuer eligibility notes are disclosure metadata, not blocks.
  - Owned: the files above

- [x] 2.2 Route comparison                            Depends on: 1.1, 1.3, 1.4
  - `lib/stocks/routes.server.ts`: for an input token, amount and real
    asset, quote Metis once per executable variant (parallel,
    capped at 4, 8 s timeout each), convert `outAmount` to real shares with
    the live multiplier, rank, label `best`, include fee, price impact,
    route label, quote time. Sell direction: variant → USDC/SOL.
  - `app/api/stocks/routes/route.ts` (rate-limited like `swap_quote`).
  - `hooks/use-stock-routes.ts`: 15 s refresh, countdown value.
  - `lib/stocks/routes.test.ts`: ranking by shares not tokens (fixture
    where the larger token amount loses), failures become `no_route` rows.
  - Owned: the files above

- [x] 2.3 Swap and fee plumbing                       Depends on: 1.1, 1.4, 0.1 (verified fee path)
  - `lib/swap/tokens.ts`: stock entries come from `executableVariants()`;
    `SwapToken` gains `stock: { ticker, issuer, variantId } | null`
    (replaces `xstock: boolean`; keep a derived `xstock` getter for callers).
  - `app/api/swap/quote/route.ts`, `app/api/swap/build/route.ts`: compliance
    checks via `checkBuild`; builds the exact selected mint.
  - `lib/swap/fee.server.ts`, `lib/fees/config.server.ts`: fee mint per the
    0.1 decision; `mintFeeBlockers` run for every stock mint.
  - `app/(app)/swap/page.tsx`: pass issuer/variant metadata instead of a boolean.
  - Tests: existing swap/metis tests pass; new cases for an Ondo (9 dec) and
    Backpack (6 dec) mint.
  - Owned: the files above

- [x] 2.4 Balances in real shares and lending compat  Depends on: 1.1, 1.3
  - `lib/solana/balances.server.ts`: known mints from the registry; each
    stock balance carries `variantId`, `multiplier`, `sharesScaled`.
  - `lib/jupiter/xstocks.ts`: `XSTOCKS` derived from registry variants whose
    `lending` is non-empty; same exports and shapes; lending code untouched.
  - `lib/analytics/events.ts`: stock props carry `ticker`, `issuer`,
    `variant_id`.
  - `app/api/balances/route.ts` DTO update.
  - Tests: balances DTO, `xstocks` still yields the same 10 mints.
  - Owned: the files above

## Wave 3 — UI

All screens follow `design.md` and the loading/connection rules in the
spec design. Each card ships its own `loading.tsx`/skeletons.

- [ ] 3.1 Stocks index `/stocks`                      Depends on: 2.1
  - Owned: `app/(app)/stocks/page.tsx`, `app/(app)/stocks/loading.tsx`,
    `components/stocks/stocks-table.tsx`, `components/stocks/stock-filters.tsx`,
    `components/stocks/stock-search.tsx`, `components/stocks/variant-cluster.tsx`,
    `components/stocks/sparkline.tsx`
  - Acceptance: search + ⌘K, labelled chain/issuer filters with counts,
    empty state with reset, `—` for missing data, works disconnected.

- [ ] 3.2 Asset detail sections                       Depends on: 2.1
  - Owned: `components/stocks/asset-header.tsx`,
    `components/stocks/price-chart.tsx`, `components/stocks/every-token-table.tsx`,
    `components/stocks/not-quoted.tsx`, `components/stocks/asset-facts.tsx`
  - Acceptance: "Fair value of one real share" header with session and
    time; every variant row incl. non-Solana marked "Solana only for now";
    explorer + copy; reasons in plain words.

- [ ] 3.3 Issuers `/issuers`, `/issuers/[id]`         Depends on: 1.2, 2.1
  - Owned: `app/(app)/issuers/page.tsx`, `app/(app)/issuers/[id]/page.tsx`,
    `app/(app)/issuers/loading.tsx`, `components/issuers/issuer-card.tsx`,
    `components/issuers/issuer-facts.tsx`, `components/issuers/issuer-assets.tsx`
  - Acceptance: every registry issuer; "What you hold" with source + checked
    date; asset table by depth with "Priced now" filter; information-only
    eligibility/redemption note.

- [ ] 3.4 Variant-aware swap and trade card           Depends on: 2.2, 2.3
  - Token picker: asset search, chain chips, variant rows (issuer, chain,
    truncated mint, check), "Your tokens" first when connected, "Popular"
    otherwise; issuer eligibility shown as information, never a geo block.
  - Routes panel: ranked variants by real shares, `Most shares` label,
    fee/impact/ETA, refresh countdown; disconnected empty state with
    Connect. Default mode auto-selects the current best route while always
    showing its exact issuer/mint; the user can pin another variant. The
    selected exact mint drives the build; CTA names the variant.
  - `StockTradeCard({ ticker })` for the detail page (Buy/Sell).
  - Owned: `components/swap/swap-card.tsx`, `components/swap/token-select.tsx`,
    `components/swap/swap-preview.tsx`, `components/swap/routes-panel.tsx`,
    `components/swap/stock-trade-card.tsx`, `hooks/use-swap.ts`

- [ ] 3.5 Account holdings                            Depends on: 2.4
  - Stock holdings grouped by real asset, shares + token amount per variant,
    USD; skeleton while loading; empty state with Buy link.
  - Owned: `components/account/wallet-balances.tsx`,
    `components/account/stock-holdings.tsx`,
    `components/account/account-panel.tsx`, `hooks/use-balances.ts`

## Wave 4 — assembly, content, simulation, release gate

- [ ] 4.1 Detail page and shell                       Depends on: 3.2, 3.4
  - Owned: `app/(app)/stocks/[ticker]/page.tsx`,
    `app/(app)/stocks/[ticker]/loading.tsx`,
    `app/(app)/stocks/[ticker]/not-found.tsx`, `components/shell/nav.ts`,
    `app/sitemap.ts`, `components/dashboard/asset-cell.tsx` (issuer label on
    lending rows)
  - Acceptance: sticky trade card; nav gains Stocks; sitemap lists
    `/stocks`, every ticker, `/issuers`, every issuer.

- [ ] 4.2 Docs and copy                               Depends on: 1.2
  - Replace "xStocks are issued by Backed Finance" with the multi-issuer
    model; new docs page "Tokenized stocks and issuers" (variants, real
    shares, multipliers, verified-only, Solana-only execution).
  - Owned: `components/marketing/docs/pages/start.tsx`,
    `components/marketing/docs/pages/resources.tsx`,
    `components/marketing/docs/pages/stocks.tsx`,
    `components/marketing/docs/docs-nav.ts`, `docs/product-vision.md`,
    `docs/roadmap.md`

- [ ] 4.3 Swap simulation per issuer                  Depends on: 2.3
  - `sim:launch` gains buy and sell scenarios for one liquid variant per
    Solana issuer (xStocks, Ondo, Backpack): compute-budget ixs first, ≤ 1232
    bytes, fee transfer exactly once, simulation ok. Thin-liquidity Ondo
    tickers record `no_route` rather than failing the run.
  - Owned: `scripts/launch-sim-check.mts`

- [ ] 4.4 Planner release gate
  - Full Done_Gate + `format:check` + `bun run build`; `bun run check:stocks`.
  - Smoke: `/stocks`, a ticker per issuer, `/issuers`, each issuer, `/swap`
    with a stock output, APIs 200; unknown ticker 404.
  - Manual walkthrough, disconnected and connected, mirroring the Anystock
    matrix: no fake zeros, quotes skeleton, CTA names variant, issuer
    eligibility disclosure visible, reduced motion, mobile width.

## Waves

| Wave | Cards | Gate |
|---|---|---|
| 0 | 0.1, 0.2 | User confirms data contract + catalog scope |
| 1 | 1.1, 1.2, 1.3, 1.4, 1.5 | Done_Gate + tests |
| 2 | 2.1, 2.2, 2.3, 2.4 | Done_Gate + tests |
| 3 | 3.1, 3.2, 3.3, 3.4, 3.5 | Done_Gate |
| 4 | 4.1, 4.2, 4.3, 4.4 | Release gate |

```mermaid
flowchart LR
  S01[0.1 sources] --> R11[1.1 registry]
  C02[0.2 contracts] --> R11 & I12[1.2 issuers] & M13[1.3 shares] & G14[1.4 compliance] & F15[1.5 fair value]
  S01 --> I12 & G14 & F15
  R11 & M13 & F15 --> A21[2.1 snapshots]
  R11 & M13 & G14 --> Q22[2.2 routes]
  R11 & G14 --> W23[2.3 swap+fees]
  R11 & M13 --> B24[2.4 balances]
  A21 --> U31[3.1 index] & U32[3.2 detail parts] & U33[3.3 issuers]
  I12 --> U33
  Q22 & W23 --> U34[3.4 swap UI]
  B24 --> U35[3.5 holdings]
  U32 & U34 --> P41[4.1 detail page]
  I12 --> D42[4.2 docs]
  W23 --> S43[4.3 sim]
  P41 & D42 & S43 & U31 & U33 & U35 --> G44[4.4 gate]
```

## Definition of "Solana parity" (release criteria)

For every verified Solana issuer in the registry (currently xStocks, Ondo, Backpack and Shift), every verified Solana variant:
1. is in the registry with proof and passes `check:stocks`;
2. appears on `/stocks`, its asset page, its issuer page and the picker;
3. is quoted and ranked by real shares on `/api/stocks/routes`;
4. can be bought and sold (build + simulate) through the exact mint chosen;
5. shows in the account panel in real shares using the live multiplier;
6. displays issuer eligibility/redemption links and passes server-side sanctions screening without geographic blocking.
