---
inclusion: always
---

# Product: Cantle

Domain: `cantlefinance.xyz` (one app, one host; see `single-app.md`).
"Cantle" replaced the working name "Seeker"; the `seeker/` app folder and
`seeker-*` spec IDs keep their original names.

Cantle is a non-custodial Solana lending app modelled on Save
(save.finance) for product and UI, and on Project 0 (app.0.xyz) for
transaction UX: an action box with a simulated preview and a health factor
before and after. Cantle writes no smart contracts. Every feature runs on
other protocols' programs through their SDKs or APIs, and every position
stays native on the venue that holds it.

## Venues at launch

- **Kamino Lend**: the xStocks market (`5wJeMr…`, `lib/kamino/reserves.ts`)
  and the Main market (USDC, SOL, and the major assets).
- **Jupiter Lend**: the xStock borrow vaults (ids 77–80) and Earn (jlUSDC).
- **Jupiter Swap**: ordinary token swaps via the Metis REST API; tokenized
  stock swaps via the hybrid execution path in "Tokenized stocks" below.
  Never Jupiter Ultra for ordinary token swaps (see `solana-tx-rules.md`).
- **Streamflow** staking pools for $CANTLE staking.
- Save and Project 0 are design references only, never venues.

## Launch feature set

1. **Wallet connect**: Privy login/logout in the header; the connected
   wallet shows as a truncated mono address with a dropdown.
2. **Dashboard** (`/`): pool tabs (Kamino xStocks, Kamino Main, Jupiter
   Lend); a summary strip (total deposits, total borrows, TVL); grouped,
   sortable asset rows with Asset/price, Deposits, Borrows, Max LTV /
   liquidation threshold, Deposit APY, and Borrow APY, with tooltips.
3. **Full lifecycle** in an action box: deposit, withdraw, borrow, repay.
   The preview shows amounts, each fee as its own line, health factor
   before and after, liquidation price, and rate impact where available.
4. **Account panel and portfolio** (right rail): per-venue positions,
   deposited and borrowed lists, health factor, and Token-2022-aware
   wallet balances.
5. **Swap** (`/swap`): ordinary tokens through Jupiter Metis with Cantle's
   platform fee; tokenized stocks through the hybrid execution path below.
6. **$CANTLE**: token price and FDV, annualized revenue, a revenue chart, the
   buyback table, and staking.
7. **Security**: venue audits, Cantle's non-custodial design, treasury and
   multisig addresses, bug bounty contact.
8. **Compliance**: ToS, privacy, and risk pages; the terms gate; geo-block;
   sanctions screening (see `single-app.md`).
9. Content routes: docs, blog, whitepaper, about, legal.

## Comparison

For every asset, the Dashboard compares, per venue: max LTV, liquidation
threshold, deposit APY, borrow APY, and available liquidity. Rates are shown
on one APY basis (`solana-tx-rules.md`: Jupiter nominal bps →
`Math.expm1`, Kamino `borrowApy` as-is).

## Core rules

- **No automatic cross-protocol move or refinance.** Cantle never moves or
  refinances a position between venues on its own. This is permanent.
- **User picks the protocol.** Every transaction is built for the venue and
  market the user explicitly picked on screen. Cantle may label the cheapest
  option, but it never silently routes to "the better rate".
- **Your wallet, your signature.** Cantle never holds funds or keys.

## Tokenized stocks

Launch scope: **Solana execution, all-issuer registry**. The registry and UX
cover every supported issuer and chain, for every real asset with at least one
verified token variant. Execution is Solana-only at parity across every
verified Solana variant. Variants on Ethereum, Base, BNB and Robinhood Chain
are listed with issuer, chain, contract, explorer link and proof, and are
marked "Solana only for now"; there is no EVM/Robinhood Chain wallet, signing,
price read, bridge, or execution at launch.

The four product rules:

- **Best-shares auto-select, manual override.** Cantle ranks every verified
  Solana variant by real shares received and selects the best one by default.
  The user can pin another issuer/variant. The CTA names the exact token:
  "Buy 0.0638 NVDA · xStocks". There is no silent issuer switch at build time;
  if the selected variant's fresh quote is worse than the reviewed one beyond
  slippage, the build fails or asks for review instead of rerouting.
- **Verified-only.** A variant is counted, quoted or routed only when it is on
  the issuer's official list and its on-chain fingerprint matches. Anything
  else is shown under "Not quoted right now" with a reason, never routed.
- **No stale numbers.** Missing or stale data renders `—` plus the reason.
- **Fair value is the headline.** The asset page price is "fair value of one
  real share", never a token's price.

### Stock swap execution

"Only Metis" is amended for stock swaps: `executionKind: "rfq"` variants (all
Ondo at the Wave 0 sign-off) route through Jupiter's Swap V2 meta-aggregator
(`/order` + `/execute`); `executionKind: "pool"` variants use the Metis-style
raw-instruction build path (Swap V2 `/build` preferred, legacy v1 only if
Wave 1 cannot use V2). JupiterZ RFQ is in scope only inside Jupiter's own Swap
API. Direct third-party aggregator integrations (DFlow, Titan, OKX) stay out
of scope.

"No Jupiter Ultra" is re-adjudicated as scoped to ordinary token swaps:
ordinary token swaps never depend on Ultra, while stock swaps may use Swap V2
`/order` + `/execute` where RFQ execution requires it. Best-shares comparison
spans both stock pipelines, and the UI never exposes which pipeline a stock
route uses.

## Revenue

- Small fees: the Kamino referrer share, a Cantle origination fee on
  borrows, and a swap platform fee. The fee rules are in
  `solana-tx-rules.md`, "Revenue fees".
- **$CANTLE** (1B fixed supply, launching 22 Dec 2026 in a Meteora DAMM v2
  pool, 5% to the team vested linearly over 6 months, per
  `content/blog/cantle-token-launch.tsx`). Value accrual:
  - A weekly buyback from a share of fee revenue, executed from a Squads
    multisig through a Jupiter swap.
  - Bought tokens are split between a burn and a Streamflow staking reward
    pool (the fee share for stakers).
  - Every buyback, burn, and reward transaction is published on the $CANTLE
    page.
- Token UI is gated on `NEXT_PUBLIC_CANTLE_MINT` and
  `NEXT_PUBLIC_CANTLE_STAKE_POOL`. When they are unset, the page shows the
  announced launch details and no broken controls.
- Never promise returns. Token, staking, and buyback copy carries a "not
  investment advice, no promise of returns" disclosure.

## Points

Fast-follow: not live at launch. `lib/points` is kept; the routes and UI
were removed on 2026-12-01.

- Off-chain, in Postgres. Points accrue only from confirmed transactions that
  the server verifies: fetch the signature, check it succeeded, check the
  signer is the wallet, and check the program ids. Never trust a
  client-supplied amount.
- Lending and staking points vest: they stay pending for 7 days and settle
  only against what the wallet still holds then (the live-position cap).
  Reading a live position can cap or remove points; it never creates them.
- Points measure net exposure per asset group (stablecoins as one group, SOL
  and its LSTs as one group, every other mint alone): supply and debt inside
  a group are netted against each other before points settle.
- No xStock points for xStock-restricted visitors: the claim route drops
  xStock legs when the geo policy is `xstock_restricted`, and the Rewards
  page hides xStock rates for them.
- A referrer earns 10% of the points their referees earn.
- Don't publish a points-to-token conversion.

## Not in this launch (fast-follow)

cantleSOL via Sanctum, Kamino Multiply/leverage, a curated Kamino vault,
bridge-in (Mayan/deBridge), TP/SL orders, the Pools page, and
Rewards/points (UI, API, cron). See `seeker/docs/roadmap.md`.

## Non-goals

- No perps, no EVM venues, no own stablecoin, no alerts or news terminal.
- No mobile app at launch (web-first).
- No in-house smart contracts.

## Launch Tickers (xStocks)

xStocks stay a highlight: 10 at launch. Four are on both venues; six are
Kamino only.

| Ticker | Kamino | Jupiter Lend |
|---|---|---|
| TSLAx | yes | yes |
| SPYx | yes | yes |
| QQQx | yes | yes |
| NVDAx | yes | yes |
| AAPLx | yes | — |
| GOOGLx | yes | — |
| METAx | yes | — |
| MSTRx | yes | — |
| HOODx | yes | — |
| CRCLx | yes | — |

**"Kamino only" tag rule:** in the UI, show a "Kamino only" tag on any ticker
whose `protocols` array (in `lib/jupiter/xstocks.ts`) does not include
`"jupiter"`. Don't hardcode the list twice — derive the tag from the
registry's `protocols` field (see `isKaminoOnly`).

xStocks are not available to US persons or in Canada, the UK, or Australia;
see the geo rules in `single-app.md`.
