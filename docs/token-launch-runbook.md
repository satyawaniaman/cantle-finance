# $CANTLE launch and treasury runbook

Operator steps for the token launch, the treasury, and the weekly buyback.
Every script below **builds unsigned transactions only**: it prints base64
and never signs or sends. Signing happens in Squads (or, for referrer
state creation, with the ops wallet). Agents never run any of these steps
against production; the owners do.

Launch facts (from `lib/token/cantle.ts`, matching the launch post): 22
December 2026, Meteora DAMM v2, 1,000,000,000 $CANTLE fixed supply, 2%
pool fee, 5% team vested linearly over six months with no cliff, no
presale.

## 1. Squads v4 multisig

1. Create a Squads v4 multisig at app.squads.so with the agreed members,
   threshold, and a timelock for config changes.
2. Copy the **vault** address (vault index 0). It is the treasury: set
   `CANTLE_TREASURY` to it. Every Cantle fee lands in this vault's ATAs.
3. Copy the **multisig** address. Set `CANTLE_MULTISIG` to it (shown on the
   Security page only).
4. Confirm the Squads v4 program id is
   `SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf` (`@sqds/multisig`
   `PROGRAM_ID`). The revenue scan excludes any tx that includes it.

## 2. Mint

1. Create the $CANTLE mint as an SPL Token mint with 6 decimals, mint
   authority = the Squads vault. (The app assumes 6 decimals and SPL Token;
   change `CANTLE_DECIMALS` in `lib/token/cantle.ts` and the swap token entry
   in `lib/swap/tokens.ts` if you choose otherwise.)
2. Mint 1,000,000,000 × 10^6 atomic to the vault's CANTLE ATA.
3. Fixed supply: after the pool is seeded (step 3) and the team vesting is
   funded (step 4), revoke the mint authority and the freeze authority.
4. Set `NEXT_PUBLIC_CANTLE_MINT`. The $CANTLE page then shows price, FDV,
   burned supply and revenue; staking stays closed until step 5.

## 3. Meteora DAMM v2 pool

Create the CANTLE/USDC DAMM v2 pool with a 2% fee from the vault through a
Squads proposal, with the agreed initial liquidity. Announce the mint
address only on cantlefinance.xyz and the official X and Telegram.

## 4. Team vesting

Create a Streamflow vesting contract for the 5% team allocation (50,000,000
$CANTLE): linear over six months, no cliff, recipient the team wallet(s),
sender the vault.

## 5. Staking pool

1. In Streamflow, create a stake pool for $CANTLE (min and max lock
   durations as agreed) and one fixed reward pool in $CANTLE. Note the
   reward pool nonce (0 for the first).
2. Set `NEXT_PUBLIC_CANTLE_STAKE_POOL` to the stake pool address. The app
   checks that the pool's mint equals `NEXT_PUBLIC_CANTLE_MINT` and disables
   staking otherwise.

## 6. Treasury ATAs

Create the vault's associated token accounts for USDC, USDT, wSOL and
CANTLE (then, optionally, any other borrow or swap output mint you want to
charge fees in). A fee is charged only into an ATA that exists and is not
frozen; with no ATA for a mint, that fee is skipped cleanly.

## 7. Kamino referrer

The referrer is the Squads vault (`CANTLE_TREASURY`), which is also the
signer that withdraws referrer fees. In this order:

1. Create the referrer's Kamino `UserMetadata` from the vault (a Squads
   proposal through Kamino's UI or SDK).
2. Run `bun run referrer:init:build --payer <ops wallet>` with
   `NEXT_PUBLIC_KAMINO_REFERRER` set to the vault address in the shell, and
   sign and send its transactions from the ops wallet. This creates every
   `ReferrerTokenState` so users never pay that rent.
3. Run `bun run check:referrer` until it exits 0.
4. Only then set `NEXT_PUBLIC_KAMINO_REFERRER` in Vercel. A referrer whose
   states are missing is omitted per build, so early users would bind to no
   referrer (Kamino records the referrer only once, at a user's first
   `UserMetadata`).

The live `referralFeeBps` is 0 on both markets (read 2026-10-29), so the
referrer earns nothing until Kamino raises it. `check:referrer` prints the
live value.

Set `CRON_SECRET` so the daily points reconciliation (`/api/cron/points-reconcile`,
04:00 UTC) runs. Watch the `oldestUnreconciledAgeHours` field in its log
line; when it exceeds 168 (7 days), raise the cron frequency (hourly on
Vercel Pro) or `PHASE2_KEY_BUDGET` in `lib/points/plan.ts`.

## 8. Environment variables (Vercel)

Names only; never paste values into the repo.

| Variable | Purpose |
|---|---|
| `CANTLE_TREASURY` | Squads vault: fee recipient, Kamino referrer, buyback signer |
| `CANTLE_MULTISIG` | Squads multisig address (Security page) |
| `CANTLE_BORROW_FEE_BPS` | Origination fee, default 10 |
| `CANTLE_SWAP_FEE_BPS` | Swap platform fee, default 20 |
| `NEXT_PUBLIC_KAMINO_REFERRER` | The vault address, after step 7 |
| `NEXT_PUBLIC_CANTLE_MINT` | $CANTLE mint |
| `NEXT_PUBLIC_CANTLE_STAKE_POOL` | Streamflow stake pool |
| `CHAINALYSIS_API_KEY` | Sanctions screening before every build |
| `JUPITER_API_KEY` | `x-api-key` for api.jup.ag (rate limits) |
| `CRON_SECRET` | Bearer secret for the points cron |
| `DATABASE_URL` | Neon Postgres for points (after step 12) |

## 9. Weekly buyback (Monday 14:00 UTC)

Covers the previous Monday to Sunday. Budget: 50% of the week's fee
revenue (origination + swap + Kamino referrer), converted to USDC where
needed. Use: 50% burned, 50% to the staking reward pool.

1. Read last week's revenue on `/cantle` (or the treasury ATAs on Solscan).
2. Swap: `bun run buyback:build --step swap --usdc <atomic> --slippage-bps 100`.
   The script refuses a quote above 0.5% price impact; split into tranches.
   Import the printed v0 message as a Squads vault transaction, review,
   approve, execute.
3. Burn half: `bun run buyback:build --step burn --cantle <atomic>`.
4. Fund stakers with the other half:
   `bun run buyback:build --step fund --cantle <atomic> --reward-pool-nonce 0`.
5. Publish: add an entry with the three signatures to
   `content/buybacks.ts`, run `bun run check:buybacks` (must exit 0), commit
   and deploy. The entry appears on `/cantle`.

Whether the Squads UI imports a base64 message directly is unverified. If it
does not, create the vault transaction with the Squads CLI or
`@sqds/multisig` `vaultTransactionCreate` from an operator machine (not a
dependency of this app).

Percentages and cadence can change with one week's notice on the blog.
Buybacks may pause. Every surface says "Not investment advice. No promise of
returns."

## 10. Referrer fee withdrawals

`bun run referrer:withdraw:build` prints one unsigned withdraw tx per
reserve with a `ReferrerTokenState`, for both markets, signer and fee payer
the vault. Import into Squads and execute. Nothing to withdraw while
`referralFeeBps` is 0.

## 11. Incidents

- **Pause every Cantle fee:** unset `CANTLE_TREASURY` and redeploy. Fee
  instructions, fee lines and the Kamino referrer disappear at the next
  deploy; transactions still build.
- **Pause swaps or a venue:** there is no in-app switch; redeploy with the
  route or market removed, and post on X and Telegram.
- **Points abuse:** points are off-chain; settle and reconcile read live
  positions, so a wallet that exits loses its credited points at the next
  reconciliation.

## 12. Points database

Rewards is not part of the launch (fast-follow, cut on 2026-12-01): its
routes, UI and cron were removed, and `lib/points` is kept for when it
ships. `bun run migrate:points`, `DATABASE_URL` and `CRON_SECRET` are needed
only then. Before setting `DATABASE_URL` in production, the owner runs
`bun run migrate:points` once against that database (agents never run it).
It only creates tables and indexes (`if not exists`).
