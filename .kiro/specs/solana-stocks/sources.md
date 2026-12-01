# Wave 0 sources: solana-stocks

Task card 0.1. Every row has a source URL and a checked date. All live
checks were read-only: no transaction was signed, broadcast, or simulated;
no migration was run; no secret value was read into output. Unsigned
quote/build inspection only.

Status legend: **verified** = checked live or against an official document on
the checked date. **documented** = official docs say so, not independently
re-produced. **open** = needs a sign-off decision or Wave 1 verification.

---

## 1. Jupiter Data API contract (`https://datapi.jup.ag`)

Primary fair-value and stock market-data source (locked decision 4).

### 1.1 `GET /v1/rwas` — asset catalog list

| Fact | Value | Evidence |
|---|---|---|
| Auth | None required; no API key, no auth header used in any test | live, checked 2026-12-01 |
| Response shape | `{rwas, total, next}`; `next` is the next offset or `null` at end | live, checked 2026-12-01 |
| Pagination | `limit` max **200** (400 above), `offset`; `next` null at end | live, checked 2026-12-01 |
| Cache header | `Cache-Control: public, max-age=60` | live, checked 2026-12-01 |
| Catalog size | **1729 rows, 1728 unique tickers** (`IBIT` duplicated); **550 assets have ≥1 token variant** | live snapshot `/tmp/cantle-wave0/jupiter-rwas-all.json`, sha256 ddcd26ab…, checked 2026-12-01 |
| Variant totals | **733 variant entries / 732 unique Solana mints** (one dupe mint listed twice under IBIT/ondo) | same snapshot |
| Variants by issuer | **ondo 492, xstocks 146, backpack 93, shift 2** | same snapshot |
| `executionKind` | **all 492 ondo = `rfq`; all other issuers = `pool`** | same snapshot |
| `tradingStatus` | all rows `active` at check time | same snapshot |
| Redemption | cash 638 variant entries, in-kind 93 (backpack), none 2 | same snapshot |
| Asset classes | equities 1541, etf 174, commodities 14 (row counts incl. zero-variant rows) | same snapshot |

### 1.2 `GET /v1/rwas/{ticker}` — asset detail

| Fact | Value | Evidence |
|---|---|---|
| Ticker matching | case-insensitive; 404 body `{"status":404,"message":"Stock not found."}` | live, checked 2026-12-01 |
| Detail fields | adds fundamentals, dividends, analystRatings, earnings plus `marketSession{_id,state,exchange,timezone,asOf,nextOpen,nextClose,updatedAt}` | live, checked 2026-12-01 |
| `marketSession` | present for US exchanges (state e.g. `"open"`); **null for non-US exchanges (LSE/HKEX) and exchange-less rows** | live, checked 2026-12-01 |
| Non-US rows | sparse price fields (null open/previousClose/volumeUsd) | live, checked 2026-12-01 |
| Variant object shape | `{mint, issuer, price, liquidity, executionKind, tradingStatus, redemption{supported,method}}` | live, checked 2026-12-01 |

### 1.3 `GET /v2/assets/stocks/24h` — per-mint market data

| Fact | Value | Evidence |
|---|---|---|
| Auth | none required | live, checked 2026-12-01 |
| Pagination | `limit` max **100**, `offset`; **total 2132 mint rows** | live, checked 2026-12-01 |
| Cache header | `max-age=15` | live, checked 2026-12-01 |
| Token program | **every row Token-2022** (`TokenzQd…`), all `isVerified: true` | live snapshot `/tmp/cantle-wave0/jupiter-stocks24h-all.json`, sha256 045d7755…, checked 2026-12-01 |
| Issuer coverage | xstocks 1524, ondo 487, backpack 94, prestocks 15, shift 8, tessera 3, superstate 1 | same snapshot |
| Coverage mismatch vs `/v1/rwas` | stocks/24h has ~1404 mint rows **not** present as rwas variants; only 729/733 rwas variant mints appear in stocks/24h (4 missing, all ondo: HON, AI, SHV, ZJAN) | snapshot diff, checked 2026-12-01 |
| `scaledUiConfig` | present on 904 rows: `{multiplier, newMultiplier, newMultiplierEffectiveAt, usdPricePrescaled, …}` | same snapshot |
| `stockData` | `{id=issuer, price, underlyingSymbol, issuerTradingHours?, direction?, leverage?}` | same snapshot |
| `issuerTradingHours` distribution | `'24/5'` 1186, null 611, `'market'` 314, `'24/7'` 21 | same snapshot |
| `includeOndoStatus` param | **no visible effect** on response for ondo rows (keys and values identical with true/false) | live A/B, checked 2026-12-01 |
| `sortBy`/`sortDir` params | accepted but **appeared ignored** — identical first row for asc/desc/bogus values | live A/B, checked 2026-12-01 |
| Data quality — nulls | `usdPrice` null for **1345/2132** rows; `liquidity` null for **1805/2132** | same snapshot |
| Freshness | `updatedAt` median ~40 s, worst ~35,286 s stale (Shift/prestocks rows) | same snapshot |

### 1.4 Documentation and stability risk

| Fact | Value | Evidence |
|---|---|---|
| Official docs | The rwas endpoints are **not in Jupiter's published API docs/OpenAPI**; no spec hosted at datapi.jup.ag (all probed paths 404); the generated `jupiter-api-rs` types do not include them | docs.rs/jupiter-api-rs source read + endpoint probes, checked 2026-12-01 |
| Portal rate limits | developers.jup.ag/docs/portal/rate-limits: keyless 0.5 RPS, Free 1 RPS, Developer 10 RPS, 60-s sliding window, `x-ratelimit-*` headers — published for api.jup.ag; **whether datapi.jup.ag shares this bucket is unverified**; keyless burst tests succeeded and datapi responses carried no `x-ratelimit-*` headers | docs + live header inspection, checked 2026-12-01 |
| Schema stability | **risk: high** — endpoints behave as internal jup.ag screeners backends; zod schemas must be tolerant (unknown/extra keys, nullable everything) and registry sync must treat schema drift as a check failure, not a crash | inference from 1.4 facts |

### 1.5 Which endpoint is the canonical catalog source?

`/v1/rwas` is the asset-and-variant catalog (550 assets, 733 variants, issuer +
executionKind + redemption per variant). `/v2/assets/stocks/24h` is per-mint
market data with much wider issuer coverage (prestocks/tessera/superstate
included) but no asset grouping. The 733-vs-2132 coverage mismatch means
neither alone is sufficient: rwas defines the launch catalog; stocks/24h
supplies per-mint prices/multiplier config. Zero-variant rwas rows are not
written to the launch registry (per design). **Sign-off question S4.**

---

## 2. Execution and fee path (Metis + Swap V2)

### 2.1 Metis status

| Fact | Value | Evidence |
|---|---|---|
| Deprecation | "Metis Swap API is no longer actively maintained and has been superseded by Swap V2" — official docs warning on the v1 fee guide | https://developers.jup.ag/docs/swap/v1/add-fees-to-swap, checked 2026-12-01 |
| Replacement | Swap API V2 at `api.jup.ag/swap/v2` live since March 2026: `GET /order` (meta-aggregator: Metis + JupiterZ RFQ + Dflow + OKX), `GET /build` (Metis-only raw instructions), `POST /execute` | https://developers.jup.ag/changelog/2026-03 and /docs/swap, checked 2026-12-01 |
| Router path fees | `/build`: `platformFeeBps` + `feeAccount`, no Jupiter swap fee, Metis-only routing | https://developers.jup.ag/docs/swap, checked 2026-12-01 |
| Meta path fees | `/order`: integrator fees via `referralAccount` + `referralFee`; Jupiter swap fee applies; observed `feeBps: 10` in default "ultra" mode with `platformFee.feeMint` = USDC on both buy and sell tests | live unsigned `/order` quote-only calls (no `taker`, no transaction assembled), checked 2026-12-01 |
| Legacy v1 | still operational keyless at `https://api.jup.ag/swap/v1` (all tests below) | live, checked 2026-12-01 |

### 2.2 Input-mint fee path — live verification (unsigned, never broadcast)

Method: keyless `GET /swap/v1/quote` with `platformFeeBps=20`, then
`POST /swap/v1/swap-instructions` with `feeAccount` set to a real initialized
throwaway token account of the **input** mint (located via public holder
data; no treasury env is configured in this repo checkout, and per repo rules
fees are disabled when `CANTLE_TREASURY` is unset). Random unfunded taker
public key; the built instructions were inspected, never signed or sent.

| Test | Result | Evidence |
|---|---|---|
| Buy NVDAx with 10 USDC, feeAccount = USDC token account | quote 200 + build 200; `swapInstruction` present, 1 setup ix; feeAccount referenced in response | live, checked 2026-12-01, raw result `/tmp/cantle-wave0/metis-fee-result3.json` |
| Buy NVDAx with 0.05 SOL, feeAccount = wSOL token account | quote 200 + build 200; 4 setup ixs + cleanup ix (wrap/unwrap); feeAccount referenced | same file |
| Docs rule | "For ExactIn swaps, the feeAccount's mint can be either the input mint or output mint … supports SPL and Token2022 tokens" | https://developers.jup.ag/docs/swap/v1/add-fees-to-swap, checked 2026-12-01 |
| Output mint is Token-2022 | NVDAx is Token-2022; input-mint fee collection does **not** require any treasury ATA in the stock mint | same live test |
| Quote `platformFee` reporting quirk | quote response `platformFee: {amount: "12690", feeBps: 20}` — matches output-mint math exactly (20 bps of gross NVDAx output), **not** input-mint math (would be 20000 atomic USDC). The quote is mint-agnostic at quote time and appears output-denominated regardless of the feeAccount passed at build time | live, checked 2026-12-01 |
| Negative control: wrong-mint feeAccount (wSOL account on USDC→NVDAx) | **build accepted (200)** — server does not reject a wrong-mint fee account at build time; correctness depends on the integrator passing the right mint. A wrong mint would fail on-chain | live, checked 2026-12-01, `/tmp/cantle-wave0/metis-fee-control-result.json` |
| Control: feeAccount with no platformFeeBps | 400 `"platformFee must be greater than 0 when feeAccount is set"` | same file |
| ExactOut availability | USDC→NVDAx ExactOut returned 400 "No routes found" — irrelevant to design (sells are ExactIn), noted for completeness | same file |

Conclusion: the input-mint Metis fee path **works** for stock buys in USDC and
SOL(wSOL) per docs + live build acceptance, so the locked fee decision needs
no per-stock-mint treasury ATAs for ordinary buys/sells. Two caveats for
Wave 1: (a) build-time acceptance is not proof of exact on-chain fee amounts —
first integration test must verify amounts via simulation on a funded
fixture; (b) `quoteToDto` currently reports `platformFee` in the output mint,
which matches what the quote API returns, but when fees are collected in the
input mint the preview must recompute the display amount in input-mint terms
(20 bps of input) rather than echo the quote field.

### 2.3 Ondo RFQ behavior — decisive comparison (unsigned, quote-only)

Same pairs, same sizes, same minute. Metis column = legacy `/swap/v1/quote`
(Metis-only routing, what Cantle uses today). Meta column = `/swap/v2/order`
without `taker` (quote only — no transaction assembled, nothing signed).

| Pair / size | Metis-only result | Meta `/order` result | Evidence |
|---|---|---|---|
| 10 USDC → NVDAon (most liquid ondo) | 57,200,057 atomic out; **price impact +8.7%**; route Manifest only | router **jupiterz**, swapType **rfq**; 63,267,739 out (+10.6% more); impact −0.29%; gasless | live, checked 2026-12-01, `/tmp/cantle-wave0/swapv2-rfq-result.json` + `/tmp/cantle-wave0/metis-fee-rfq-result.json` |
| 10 USDC → NVOon (thin ondo) | 40,000 atomic out; **impact +99.98%** — untradeable dust | router jupiterz rfq; 235,368,195 out (**~5,884× more**); impact +0.08%; inUsd 9.996 → outUsd 10.004 | same files |
| 0.1 NVDAon → USDC sell | 12,591,229 atomic; **impact +21.1%**; routed NVDAon→USDT→USDC via Manifest/Deriverse | router jupiterz rfq; 15,744,963 out; impact −0.09% | same files |
| 10 USDC → NVDAx (xstocks) | 6,332,512 out; impact +0.006%; Whirlpool | router **metis** won the competition; 6,336,489 out; impact −0.14% | same files |
| SOL→NVDAon | quote exists; multi-hop SOL→USDC(BisonFi)→NVDAon(Manifest); impact +8.7% | not re-tested; RFQ path quotes any input because meta-router composes | live, checked 2026-12-01 |

Pair-constraint facts:

- **Every ondo variant is `executionKind: "rfq"`** in the Data API (492/492).
  xStocks/Backpack/Shift are `pool`.
- RFQ liquidity is **only reachable through the meta-aggregator**
  (`/order` + `/execute`). Metis-only routing — legacy v1 **and** Swap V2
  `/build` alike — never includes JupiterZ RFQ. Sources:
  https://developers.jup.ag/docs/swap ("Router: Metis only"),
  https://developers.jup.ag/docs/swap/migration/metis-to-meta-aggregator,
  checked 2026-12-01.
- Jupiter's user docs confirm Ondo trading is RFQ-based with market-hours
  mint/redemption: "Ondo … 24/7 on some tokens, 24/5 on the rest, with RFQ
  liquidity"; the January 2026 Jupiter announcement: "More than 200 tokenized
  stocks are now available through JupiterZ (RFQ) with NYSE-backed liquidity.
  Minting and redemption happen during market hours while liquidity remains
  available after close." Sources: https://docs.jup.ag/user-docs/trade/spot/tokenized-stocks,
  linkedin.com/posts/jupiter-onchain (2026-01-21), both checked 2026-12-01.
- Third-party chain data agrees Ondo barely trades in pools: Bitquery RFQ
  docs note xStocks saw ~390k pool trades in a day while all Ondo tickers
  together had ~20. https://docs.bitquery.io/docs/blockchain/Solana/solana-rfq-api/,
  checked 2026-12-01.
- RFQ fills are firm quotes: meta response showed `slippageBps: 0`,
  `swapType: "rfq"`, `gasless: true` (maker pays gas), `requestId` for
  `/execute`. Ultra mode carried a Jupiter `feeBps: 10` denominated in USDC.
  Whether/how integrator referral fees (`referralAccount` + `referralFee`)
  can be denominated in the input mint per the locked fee design is
  **unverified — Wave 1 item**.

### 2.4 The central conflict this creates

- design.md data-sources table: "Route — Jupiter Metis `/quote` per variant.
  Only Metis (product.md). Multi-aggregator (DFlow/Titan/OKX) is out of scope."
- Repo rule: "No Jupiter Ultra."
- Empirical fact: **Metis-only routing makes all 492 ondo variants economically
  untradeable** (8.7% impact on the best name, ~100% on thin names, vs ~0%
  through RFQ). **351 of the 550 catalog assets (64%) have only ondo — i.e.
  only RFQ — variants**, so under Metis-only routing the launch catalog
  collapses from 550 assets to the 199 with a pool-routed variant, violating
  locked decision 5 (every real asset with ≥1 verified variant).
- JupiterZ is not a third-party aggregator of the DFlow/Titan/OKX kind — it is
  Jupiter's own RFQ inside Jupiter's own Swap API — but it is unreachable from
  Metis-only endpoints regardless. **Sign-off question S1.**

---

## 3. Issuer official sources and provenance

### 3.1 xStocks (Backed Assets)

| Fact | Value | Evidence |
|---|---|---|
| Official machine-readable list | `https://api.xstocks.fi/api/v2/public/assets` (public, no auth; `pageSize` max 100) | live, checked 2026-12-01 |
| Per-asset multiplier | `…/assets/{id}/multiplier?network=Solana` (network param case-sensitive) returns `currentMultiplier/newMultiplier/activationDateTime`; live NVDAx multiplier 1.001701196801074 | live, checked 2026-12-01 |
| Asset detail fields | ISIN, underlying ISIN, `tradingHoursMode`, `currentPeriod`, `openNow`, `nextChangeAt`, deployments incl. Solana mint | live, checked 2026-12-01 |
| On-chain provenance | 8 decimals; mintAuthority `7pt9tkct…`, scaledAuthority `S7vYFFWH…` shared across tokens; SPYx shows a pending multiplier change (1.00573→1.00747 with effective time) — confirms `newMultiplierEffectiveTimestamp` must be honoured | on-chain read, checked 2026-12-01 |
| Terms/disclosure links to display | xstocks.fi product/legal pages + the per-asset ISIN — exact URL list to be pinned in card 1.2 from the API's document fields | api surface verified; copy pinning deferred, checked 2026-12-01 |

### 3.2 Ondo Global Markets

| Fact | Value | Evidence |
|---|---|---|
| Official machine-readable list | docs.ondo.finance/partner-docs/tokens with downloadable CSV: **484 rows**, columns for Ethereum/BSC/Solana/HyperEVM/Robinhood Chain addresses, ISIN, Type (Stock 344 / ETF 130 / Portfolio 9 / Currency 1); all rows have Solana addresses | live download, checked 2026-12-01 |
| Secondary metadata API | `https://api.gm.ondo.finance/v1/assets/all/metadata` | live, checked 2026-12-01 |
| Provenance heuristics | symbols end `on`; mints are `…ondo` vanity; on-chain: 9 decimals, shared authorities (mint/scaled/pausable `9foMHsSD…`, freeze `51QVCuHf…`); live multipliers (NVDAon 1.0017152…, AAPLon 1.0039083…) match Jupiter `scaledUiConfig` | on-chain read, checked 2026-12-01 |
| Execution reality | RFQ-only (section 2.3) — the registry may list them, but executability depends on sign-off S1 | derived |

### 3.3 Backpack

| Fact | Value | Evidence |
|---|---|---|
| Official list | `https://backpack.exchange/tokenized-stocks/assets` — Next.js `__NEXT_DATA__` embeds `props/pageProps/data/securities`: **95 entries** `{ticker,name,mint,kind}` (83 stock, 12 ETF/fund) | live scrape, checked 2026-12-01 |
| API stability risk | embedded-page scrape, not a documented API — moderate drift risk; the rwas/stocks24h endpoints cross-check | inference |
| Provenance | mints are ticker-prefix vanity (e.g. `NVDAVu…xNjv`); on-chain: 6 decimals, per-token mintAuthority == scaledAuthority, shared freezeAuthority `2cVYpag…`, multiplier 1 | on-chain read, checked 2026-12-01 |
| Token extensions | permanentDelegate, pausable, confidentialTransferMint, transferHook (program unset), scaledUiAmount — `mintFeeBlockers` must pass these per design (transferHook with null program is already non-blocking) | on-chain read, checked 2026-12-01 |

### 3.4 Shift

| Fact | Value | Evidence |
|---|---|---|
| Official list | **no machine-readable official list found** — only GitBook doc tables (shiftrwa.gitbook.io): Shift Stocks (`SPYs` etc.) and leveraged Series Tokens (`TSL2Ls`…, `…SHFT` vanity mints) | docs read, checked 2026-12-01 |
| Jupiter coverage | only 2 shift variants in rwas; 8 shift rows in stocks24h | snapshots, checked 2026-12-01 |
| On-chain | 8 decimals, single authority `3U9Zwjou…`, **no freeze authority, no pausable extension**, multiplier 1, minimal extensions | on-chain read, checked 2026-12-01 |
| Provenance risk | **high** — without a machine-readable issuer list, provenance rests on GitBook tables + Jupiter verified tags. **Sign-off question S3** | derived |

### 3.5 Display-only / out-of-scope issuers

| Issuer | Finding | Evidence |
|---|---|---|
| Robinhood | `https://api.robinhood.com/rhj/assets` JSON — ERC-20 on Robinhood Chain 4663, includes multipliers; non-Solana, display/compare only | live, checked 2026-12-01 |
| Coinbase / bStocks | not re-verified this wave; neither appears in Jupiter rwas/stocks24h issuer tags at check time — treat as future-issuer records only | snapshots, checked 2026-12-01 |
| prestocks/tessera/superstate | present in stocks24h (15/3/1 rows) but **absent from rwas variants** — outside the launch catalog unless rwas adds them | snapshots, checked 2026-12-01 |

---

## 4. Catalog-scale performance

Measured inputs: 550 launch assets, 733 variants, 732 unique mints, all
Token-2022 (stocks24h), 142 assets multi-variant.

| Concern | Scale math | Mitigation / note |
|---|---|---|
| Treasury ATA enumeration in `feeMints()` | worst case 732 stock ATAs + 732 Token-2022 mint reads + existing Kamino/swap mints ≈ 1,464+ keys → ~15 × `getMultipleAccountsInfo` batches per 5-min snapshot refresh. Unnecessary: input-mint fee design means ordinary buys need only USDC/wSOL treasury ATAs and ordinary sells only USDC/etc. — stock-mint ATAs are only needed for stock→stock or stock-denominated edge pairs | keep fee-mint enumeration venue-driven (input/output mints actually supported), not catalog-driven; document in 1.x cards |
| Registry generation | 733 variants in a committed `registry.data.ts` ≈ a few hundred KB of TS — fine for bundling if tree-shaken by ticker, but the full-array import is heavy for mobile bundles | generate plain data + lazy accessors; measure in 1.1 |
| Market-data fan-out | full-catalog detail sessions = 550 `/v1/rwas/{ticker}` calls; at keyless-unverified limits this is minutes per sweep — must be a scheduled snapshot, never request-time | design already says committed registry + server snapshot; freshness SLA sign-off S2 |
| stocks/24h full sweep | 22 pages × 100 — cheap (~22 calls, cache max-age 15 s but sweep can be 30–60 s cadence) | fine as a server poll |
| Rate budget | datapi keyless tolerated bursts in testing but no published limits; api.jup.ag keyless is 0.5 RPS — a 550-asset detail sweep plus quote traffic will not fit keyless on api.jup.ag; quotes are user-driven (1–2 per preview) | **a portal API key is effectively required for production**; sign-off S2 |
| Quote cardinality | best-shares ranking needs one quote per candidate variant per trade — typically 1–3 (max variants/asset observed is small; 142 multi-variant assets) | quote on demand at preview time, never catalog-wide |
| Null/stale data | 63% of stocks24h rows have null `usdPrice`, 85% null `liquidity`; Shift/prestocks rows up to ~10 h stale | fair-value display must tolerate nulls → `—` per design; ranking must use real quotes not `liquidity` |

---

## 5. Sign-off questions (must be answered before Wave 1)

**S1 — Execution path / Ondo (blocking, conflicts with locked decision 5).**
Metis-only routing makes all 492 ondo variants untradeable (8.7%–99.98%
impact vs ~0% via RFQ), and 351/550 assets (64%) are ondo-only. Options:
(a) adopt Swap V2 `/order` + `/execute` for stock swaps (RFQ access; assembled
tx — no custom compute-budget composition, Jupiter manages landing, Jupiter
swap fee in ultra mode; integrator fees via referralAccount/referralFee with
unverified mint flexibility); (b) keep Metis/V2-build and drop or demote
ondo variants (catalog collapses to 199 assets, violating locked decision 5);
(c) hybrid: meta path for rfq-kind variants, build path for pool-kind
variants; (d) re-scope "Only Metis" in product.md explicitly. The Planner
recommends (c) or (a), and notes the repo rule "No Jupiter Ultra" predates
Swap V2 and needs re-adjudication either way.

**S2 — Jupiter API key + data freshness SLA.** Production effectively
requires a portal API key (rate budget §4). Which tier, and who owns the key?
What staleness threshold flips fair-value/price displays to `—` (proposed:
stocks24h `updatedAt` older than 15 min; rwas detail `marketSession` absent →
treat session as unknown, never assume open)?

**S3 — Shift provenance.** No machine-readable official list exists. Options:
(a) include the 2 shift variants with provenance = GitBook table + Jupiter
verified tag + on-chain authority match; (b) exclude Shift at launch.
Planner recommends (a) with a `provenance: "docs-table"` fingerprint input so
drift is caught by `check:stocks`.

**S4 — Canonical catalog source.** Confirm: `/v1/rwas` defines the launch
catalog (550 assets/733 variants); `/v2/assets/stocks/24h` is per-mint market
data only; the 4 ondo variant mints missing from stocks24h (HON, AI, SHV,
ZJAN) fall back to rwas variant `price` for fair value with a staleness flag.

**S5 — Fee-preview semantics.** Confirm the preview recomputes the platform
fee in input-mint terms (bps × input amount) for buys rather than echoing the
quote's output-denominated `platformFee.amount`, and that exact on-chain fee
amounts are verified by simulation in the first Wave 1 integration test
(build-time acceptance alone does not prove amounts — §2.2 caveats).

---

## 6. Sign-off resolutions (user, 2026-12-01)

- **S1 — resolved: hybrid per variant.** Stock swaps route through the Swap V2
  meta-aggregator (`/order` + `/execute`) for `executionKind: "rfq"` variants
  (all Ondo), and through Metis-style raw-instruction building (Swap V2
  `/build` or legacy v1 — Wave 1 picks, preferring maintained V2) for
  `executionKind: "pool"` variants (xStocks/Backpack/Shift). Consequences the
  Wave 0.2/1.x cards must absorb:
  - product.md "Only Metis" is amended for stock swaps: JupiterZ RFQ via
    Jupiter's own Swap API is in scope; third-party aggregators
    (DFlow/Titan/OKX as direct integrations) remain out of scope.
  - the "No Jupiter Ultra" rule is re-adjudicated as: no Ultra-era dependency
    for ordinary token swaps; stock swaps may use Swap V2 `/order`+`/execute`
    where RFQ execution requires it.
  - two tx pipelines exist for stocks: meta path (assembled tx, Jupiter
    managed landing, firm RFQ quotes with slippageBps 0, gasless fills) and
    build path (Cantle-composed tx, blockhash+lastValidBlockHeight
    confirmation per solana-tx-rules). Confirmation/priority-fee rules apply
    in full to the build path; the meta path's landing semantics must be
    documented in protocols.md as the deliberate exception.
  - integrator fee mechanics on the meta path (`referralAccount` +
    `referralFee`, mint flexibility vs the locked input-mint fee design) are
    the first Wave 1 verification item before any fee line is shown on an
    RFQ-routed trade.
  - best-shares auto-select compares variants across both pipelines; the UI
    never exposes which pipeline is used.
- **S3 — resolved: include Shift at launch** with `provenance: "docs-table"`
  (GitBook tables + Jupiter verified tag + on-chain authority match), the
  fingerprint input recorded so `check:stocks` catches drift.
- **S4 — resolved: confirmed as proposed.** `/v1/rwas` defines the launch
  catalog; `/v2/assets/stocks/24h` is per-mint market data only; the 4 ondo
  variant mints missing from stocks24h fall back to rwas variant price with a
  staleness flag.
- **S2 — partially resolved.** A Jupiter Portal API key is required for
  production (portal.jup.ag; one key covers every Jupiter API; env var
  `JUPITER_API_KEY` already wired). **Key type: Server key** — every Jupiter
  call in Cantle is made server-side (`lib/**/*.server.ts`), never from the
  browser/app, and only Server keys use the organization's rate limits.
  Publishable keys are for embedding in user-facing clients and only get
  keyless rate limits plus attribution — wrong fit for this architecture.
  Never expose the Server key client-side; it stays in `.env.local` /
  deployment secrets, uncommitted. Recommended tier Developer (10 RPS);
  keyless 0.5 RPS is per-IP and unworkable because the server proxies all
  users. Free tier is fine for development. Owner/tier purchase deferred to
  launch ops. Fair-value staleness: displays flip to `—` when stocks24h
  `updatedAt` is older than 15 minutes; missing `marketSession` means unknown
  session, never assume open.
- **S5 — resolved: confirmed.** Fee previews recompute in input-mint terms
  (bps × input amount) rather than echoing the quote's output-denominated
  `platformFee.amount`; exact on-chain fee amounts are simulation-verified in
  the first Wave 1 integration test.

## Appendix: raw evidence files (local, ephemeral)

- `/tmp/cantle-wave0/jupiter-rwas-all.json` — 1729 rwas rows, sha256 ddcd26ab…
- `/tmp/cantle-wave0/jupiter-stocks24h-all.json` — 2132 stocks24h rows, sha256 045d7755…
- `/tmp/cantle-wave0/metis-fee-rfq-result.json` — ondo/xstock Metis route cases
- `/tmp/cantle-wave0/metis-fee-result3.json` — input-mint fee quote+build results
- `/tmp/cantle-wave0/metis-fee-control-result.json` — negative/fee controls
- `/tmp/cantle-wave0/swapv2-rfq-result.json` — meta vs Metis comparison
- scripts used: `metis-fee-check3.mjs`, `metis-fee-control.mjs`, `swapv2-rfq-check.mjs` (same dir)

All checked dates are 2026-12-01. Nothing was signed, broadcast, or migrated.
