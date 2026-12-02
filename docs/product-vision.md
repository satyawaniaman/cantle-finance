# Cantle product vision (source of truth for public claims)

Status: first decided by the user on 2026-10-12 (token launch parameters
2026-10-13); rewritten for the single-app launch on 2026-10-29. The app,
docs, whitepaper, FAQ, and legal pages must not claim anything that isn't in
this file. If a surface needs a claim that isn't here, add it here first.

## What Cantle is

Cantle is a **non-custodial lending app on Solana** at `cantlefinance.xyz`,
one app on one host. It runs no lending contracts and issues no stablecoin.
Every position stays native on the venue that holds it: Kamino or Jupiter
Lend. The product and UI follow Save (save.finance); transaction previews
follow Project 0.

One-line positioning: **lend and borrow across Kamino and Jupiter Lend in
one place, including against your tokenized stocks, without your position
ever leaving the venue that holds it.**

## Products

Describe these in the present tense, as features of the app.

### Dashboard: lend and borrow
- Pool tabs for each venue market: Kamino xStocks, Kamino Main, and Jupiter
  Lend (xStock borrow vaults and Earn).
- For every asset: deposits, borrows, max LTV and liquidation threshold,
  deposit APY, and borrow APY, live from the venue.
- All rates are shown on **one APY basis**: Jupiter Lend's nominal rate is
  converted (APY = e^r − 1); Kamino's APY is used as-is.
- Deposit, withdraw, borrow, and repay in one action box. The preview shows
  the amounts, every fee as its own line, the health factor before and
  after, and the liquidation price before you sign.
- Cantle may label one market "Lowest cost for this amount". It never picks
  for you: you choose the venue, Cantle builds the transaction for that
  venue, and you sign it in your own wallet.
- Market-hours safety: tokenized-stock prices pause outside market hours and
  venues pause markets around session changes and corporate actions. Cantle
  shows that state in words and won't build a transaction against a stale or
  paused market.

### Portfolio and health
- Your positions on Kamino and Jupiter Lend in one panel: deposits, debt,
  health factor, and wallet balances, on current on-chain values.

### Swap
- Swap tokens, including buying tokenized stocks, through Jupiter's
  routing. Cantle doesn't run its own router.
- The quote, including every fee, is shown before you sign.

### $CANTLE
- See "Token" below. The $CANTLE page shows price, FDV, annualized revenue,
  a revenue chart, every buyback, and staking.

### Security
- Venue audits, Cantle's non-custodial design, treasury and multisig
  addresses, and a bug bounty contact.

## After launch

Cut from the minimal launch on 2026-12-01 (fast-follow). Don't describe
these as live features until they ship.

### Pools
- Every venue market and vault Cantle supports, with its TVL and your
  equity in it.

### Rewards
- Points for app activity, from transactions that confirmed on-chain and
  that Cantle verifies. Points/day, rank, a pseudonymous leaderboard, and
  referral codes: a referrer earns 10% of the points their referees earn.
- Points verified on the old waitlist (100 for verifying an email) are
  historical.
- Don't state a points-to-token conversion. Say "no relationship between
  points and the token exists at launch".

## Token

- **$CANTLE**: fixed supply **1,000,000,000**.
- Launches **22 December 2026** as a **direct open-market launch** in a
  **Meteora DAMM v2** pool with a **flat 2% trading fee** — no fee scheduler.
  No presale, no private round, no ICO — nothing is sold before launch.
- Team allocation: **5% of supply, vested linearly over 6 months, no cliff**.
- Mechanics (publishable from the single-app launch):
  - A share of Cantle fee revenue funds a **weekly buyback** of $CANTLE,
    executed from a Squads multisig through a Jupiter swap.
  - Bought tokens are split between a **burn** and a **Streamflow staking
    reward pool**, which is the fee share for stakers.
  - Every buyback, burn, and reward transaction is published on the $CANTLE
    page.
  - Don't state the revenue share percentage or the burn/staking split
    until the user sets them.
- Still unpublished — never state: initial liquidity/LP details and the
  contract address (announced only on official Cantle channels).
- Always add: not investment advice, no promise of returns; nothing is an
  offer to sell or a solicitation; any token offered as Cantle's before
  launch is not us.

## Fees

- Cantle fees: an origination fee on borrows (default 10 bps of the
  borrowed USDC) and a platform fee on swaps (default 20 bps). Cantle also
  receives Kamino's referrer share on users it refers to Kamino; that comes
  out of Kamino's fee, not an extra charge.
- State fee amounts only as the current configured values, and always next
  to "shown in the quote before you sign". The ToS lists the fee schedule.
- Venue fees and rates are set by the venue.

## Principles (still true, keep using them)
- **You pick.** Ranking orders the list; it never routes for you.
- **No automatic refinance or migration.** Cantle never moves a position
  between venues on its own. This is permanent.
- **Your position stays native.** It lives on Kamino or Jupiter Lend, not
  in a Cantle contract or pooled account.
- **Your wallet, your signature.** Cantle never holds funds or keys. Every
  transaction is checked to make sure your wallet pays the fee before your
  wallet is asked to sign, and each one carries a priority fee.
- **No invented numbers.** Rates, limits and liquidity come from the venues
  live. Docs show no sample figures presented as real.

## Explicitly not Cantle
- Not a lender, not a stablecoin issuer, not a custodian, not a broker.
- No router of its own (Swap uses Jupiter).
- Nest is **not** a Cantle venue (it lends nUSD, not USDC). Don't list it.
- No perps or EVM chains. Looping/leverage, an LST, bridging, and TP/SL are
  not live at launch; don't describe them as features.

## Availability
- Not available in sanctioned jurisdictions. Tokenized-stock issuer
  eligibility/redemption rules are disclosed as issuer information, but Cantle
  does not add issuer or geographic blocking to secondary-market swaps or
  lending.

## Venues and issuers (verified 2026-10-12)
- Lend and borrow venues: Kamino (xStocks and Main markets), Jupiter Lend.
- Collateral on the xStocks markets: xStocks. The lending registry is in
  `lib/jupiter/xstocks.ts`; the multi-issuer stock-trading registry is separate.
  Derive counts from the registries and never hardcode them.
  Badge rule: "Only on <venue>", derived from the registry.
- Don't claim any tokenized-stock issuer other than xStocks is borrowable on
  Kamino or Jupiter Lend.
- Unverified, so don't publish: Kamino's total equity count ("60+").
