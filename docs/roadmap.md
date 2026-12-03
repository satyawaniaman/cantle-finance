# Cantle Roadmap

Updated 2026-10-29. Cantle is one app on `cantlefinance.xyz`, modelled on
Save for product and UI and on Project 0 for transaction UX. No in-house
smart contracts. Rules: `.kiro/steering/product.md`, `single-app.md`,
`solana-tx-rules.md`.

## Done

- **seeker-foundation**: steering, skills, pinned dependencies, typed env,
  PostHog, CI, the Kamino and Jupiter Lend borrow builders, the
  Signing_Path (`lib/privy/sign.ts`), `sendAndConfirm`, priority fees, and
  the SDK compat spike (GO for both).
- **Marketing and waitlist work** (`cantle-marketing-app-split`,
  `cantle-marketing-site`, `cantle-waitlist-site`): landing page, blog,
  docs, whitepaper, legal pages, and a waitlist with points. Merged into
  `foundation` (`b96fd1c`). The specs' two-host split is superseded; their
  content pages become routes inside the one app.

## Launch

Everything below ships in the first production release.

**Minimal launch (2026-12-01).** The launch keeps the revenue core and
cuts the rest to fast-follow. Kept: wallet connect, the Dashboard with the
full lending lifecycle and the origination fee, the account panel, Swap
with the platform fee, $CANTLE (launch facts until the token exists),
Security, compliance, and the content and legal routes. Cut: the Pools page
(it repeats the Dashboard's pool tabs and the account panel) and Rewards
(UI, API routes and the points cron; it needs a database, a migration and
a cron that are not set up). `lib/points` stays in the tree. `/pools`,
`/rewards` and `/docs/rewards` 307-redirect until they ship.

| # | Item | Notes |
|---|---|---|
| L0 | One app, one host | `proxy.ts` 308-redirects `www.`, `app.`, `waitlist.` to the apex and applies geo rules. One root layout and one dark Save-style theme. `/` is the Dashboard. Waitlist UI retired. |
| L1 | Wallet connect | Privy login/logout in the header; truncated mono address dropdown. |
| L2 | Dashboard | Pool tabs: Kamino xStocks, Kamino Main, Jupiter Lend (xStock vaults 77–80 + Earn). Summary strip, grouped sortable asset table, one APY basis, "Kamino only" tag via `isKaminoOnly`. |
| L4 | Full lifecycle | Deposit, withdraw, borrow, repay in a P0-style action box with a preview (fees as separate lines, health before/after, liquidation price, rate impact). Kamino `KaminoAction` builders for both markets; Jupiter `buildOperateTx` deltas plus Earn (jlUSDC). Production build routes replace `/api/spike/build`. |
| L5 | Account panel and portfolio | Per-venue positions (Kamino obligations, Jupiter position NFTs), health factor (`lib/borrow/health.ts`, bigint, tested), Token-2022-aware wallet balances. |
| L6 | Swap | Jupiter Metis `/quote` + `/swap-instructions` with Cantle's direction-aware platform fee for pool variants; RFQ stock variants use Jupiter Swap V2 managed orders with no Cantle platform fee. |
| L7 | Fees | Kamino referrer on a user's first Kamino action, only when Cantle's `ReferrerTokenState` exists for every touched reserve (referrer-fee withdraw script that only builds a tx). Origination fee on every borrow, in the borrowed mint (`CANTLE_BORROW_FEE_BPS`, default 10 bps). Swap fee (`CANTLE_SWAP_FEE_BPS`, default 20 bps). All disabled when `CANTLE_TREASURY` is unset. |
| L9 | $CANTLE | Token launch 22 Dec 2026. Price and FDV (Jupiter price API), annualized revenue from treasury fee ATAs and Kamino referrer fees, revenue chart, buybacks table, Streamflow staking. Gated on `NEXT_PUBLIC_CANTLE_MINT` / `NEXT_PUBLIC_CANTLE_STAKE_POOL`; shows the announced launch when unset. Runbook `docs/token-launch-runbook.md` and `scripts/buyback.mts` (builds an unsigned swap for a Squads proposal). |
| L10 | Security | Venue audits (Kamino, Jupiter Lend, Streamflow, Meteora, Squads), Cantle's non-custodial design, treasury and multisig addresses from env, bug bounty contact. |
| L11 | Compliance | ToS, privacy, and risk pages updated for fees, token, staking, and venues; first-visit ToS and jurisdiction attestation gate; geo-block (sanctioned jurisdictions fully; issuer eligibility/redemption information disclosed without secondary-market issuer geo-blocking); Chainalysis sanctions screening before every build; fee disclosure on every preview; token disclosures. |
| L12 | Content routes | `/docs`, `/blog`, `/whitepaper`, `/about`, `/terms`, `/privacy`, `/risk`, `/cookies`, restyled inside the app shell. |

Status 2026-10-30: L0–L12 are implemented on `foundation`; lending and swap
builders pass the mainnet simulation (`bun run sim:launch`). Staking is
simulated once Cantle's own Streamflow pool exists.

**Referral finding (2026-10-29):** the live Kamino `referralFeeBps` is 0 on
both the Main and the xStocks market, so the Kamino referrer earns 0 bps
today. Launch revenue is the origination fee and the pool swap fee; the referrer
stays wired so it pays out if Kamino raises the rate.

### Token mechanics (documented in docs and whitepaper)

- Weekly buyback from a share of fee revenue, executed from a Squads
  multisig through a Jupiter swap.
- Bought tokens are split between a burn and a Streamflow staking reward
  pool (fee share for stakers).
- Every buyback, burn, and reward transaction is published on the $CANTLE
  page.

### Before the first deploy (user actions)

- Replace the mock entity in `components/marketing/company.ts`.
- Set `CANTLE_TREASURY` to the Squads vault, plus the fee bps, referrer,
  Chainalysis key, and token env vars.
- Split the Helius browser and server keys; add the apex to the Privy and
  Helius allowlists.
- Create the Vercel project at the repository root and attach the four hostnames.
- Run `bun run check:launch`; it validates production readiness without printing secrets.

## Fast-follow (after launch)

| Item | Notes |
|---|---|
| Pools (was L3) | Every venue market or vault with TVL and "your equity". Cut from the minimal launch on 2026-12-01; `/pools` 307s to `/` until it returns. |
| Rewards (was L8) | Off-chain points in Neon from server-verified confirmed transactions; points/day, rank, pseudonymous leaderboard, referral codes (referrer earns 10% of referee points). `lib/points` and `scripts/migrate-points.mts` are kept (never run by agents); the routes, UI and cron were removed on 2026-12-01. Needs `DATABASE_URL`, the points migration and `CRON_SECRET`. |
| cantleSOL | White-label LST via Sanctum, plus a Stake-and-Deposit button. |
| Kamino Multiply / leverage | klend-sdk leverage builders with a Jupiter swap leg (swap fee applies). |
| Curated Kamino vault | "Cantle USDC" Kamino Earn vault with a performance fee, run from Squads. |
| Bridge-in | Mayan (`referrerBps`) or deBridge DLN (`affiliateFeePercent`). |
| TP/SL | Kamino obligation orders where the market enables them. |
| Health alerts | Email and/or push before liquidation. |
| Mobile | Mobile wallet adapter / Solana Seeker support. |
| klend user LUTs | For very large Kamino obligations whose action doesn't fit in 1232 bytes. Today they get `stepMode: false` and a "manage on Kamino" link. |
| Shared rate-limit store | Upstash or Vercel KV, if logs show abuse of the in-memory per-instance limiter. |

## Not planned

Perps, EVM venues, an own stablecoin, Save or Project 0 as venues, and any
automatic cross-protocol move or refinance.
