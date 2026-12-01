---
inclusion: always
---

# Solana transaction rules

These rules apply to every transaction Cantle builds, signs, or sends.

## Confirmation

- Confirm by blockhash plus `lastValidBlockHeight` via `sendAndConfirm` in
  `lib/solana/send-confirm.ts`. Never confirm on a bare signature alone.
- Don't cap `maxRetries` on send.

## Fees

- Every transaction gets a priority fee: a compute-unit price ix and a
  compute-unit limit ix, from `lib/solana/compute-budget.ts`
  (`web3ComputeBudgetIxs` / `kitComputeBudgetIxs`).
- Priority fee estimates come from `clampPriorityFee(estimate, limit)` in
  `lib/solana/priority-fee.ts`, which floors and caps the estimate so
  `clampPriorityFee(estimate, limit) · limit ≤ MAX_PRIORITY_FEE_LAMPORTS · 10^6`.

## Amounts

- Use bigint (or BN where an SDK requires it) for every on-chain amount.
  Floats and `number` are for display only, via `lib/decimal.ts` and
  `lib/format.ts`.

## Oracle price: operate vs liquidate

- Size a Jupiter borrow using the operate oracle price
  (`oraclePriceOperate`), never the liquidation price. Mixing the two
  under- or over-sizes the borrow relative to what the protocol will allow.

## Rate-basis normalization

Both protocols must display on the same APY basis before they're compared:

- **Jupiter**: nominal bps → APY via continuous compounding:
  `borrowRateAnnual = Math.expm1(bps / 10_000)`.
- **Kamino**: `borrowApy` is used as-is; it's already an APY.

Don't compare Jupiter's raw nominal bps against Kamino's `borrowApy` — they
are not the same basis.

## Signing

- `assertFeePayer(bytes, expectedAddress)` runs before every signature
  request. It throws if the wire transaction's fee payer isn't the active
  wallet, so a mismatched builder never reaches the wallet prompt.
- Privy's `signAndSendTransaction` is never used. Sign with
  `signTransaction`, then broadcast and confirm through
  `lib/solana/send-confirm.ts`, so confirmation always follows the rules
  above.
- The Signing_Path (`lib/privy/sign.ts`) is the only code that signs. It
  accepts wire bytes from either protocol's builder — it never branches on
  which SDK produced them.

## Size limit

- `MAX_TX_BYTES = 1232`. A builder that produces a larger transaction must
  split it (setup vs lending) rather than send an oversized tx.

## Revenue fees

These are Cantle's revenue fees. They are separate from the priority fee
above, and every rule above still applies to the transactions that carry
them.

- **Treasury.** The fee recipient is the owner address in `CANTLE_TREASURY`
  (intended to be a Squads vault). Fee token accounts are that owner's ATAs.
  When `CANTLE_TREASURY` is unset or invalid, every Cantle fee is disabled
  cleanly: no fee instruction, no fee line, no error. Never send a fee to a
  placeholder, default, or hardcoded address.
- **Kamino referrer.** Kamino records a referrer only when the user's
  `UserMetadata` is first initialized, and it can't be changed afterwards.
  Every Kamino action builder, in both markets, chooses the `referrer` like
  this:
  - Read the user's `UserMetadata` first. If it exists, pass `none()`, so
    klend uses the referrer already stored there.
  - Pass `NEXT_PUBLIC_KAMINO_REFERRER` only when no `UserMetadata` exists,
    `CANTLE_TREASURY` is valid, and Cantle's `ReferrerTokenState` already
    exists for every reserve the action touches. Otherwise pass `none()`
    and log one warning per reserve that lacks the state.
  - Never pass a referrer that differs from the one stored in the user's
    `UserMetadata`.
  - Never init Cantle's `ReferrerTokenState` in a user tx: with a referrer
    set and its state missing, klend adds `initReferrerTokenState` to the
    user's setup ixs and the user pays the rent. Referrer states are created
    by an ops script (`referrer:init:build`) that builds an unsigned tx.
  - The live `referralFeeBps` is **0** on both the Main and the xStocks
    market (read 2026-10-29), so the referrer earns nothing today. Read each
    market's live `referralFeeBps` rather than assuming a rate.
  - Claiming referrer fees is a script that builds an unsigned
    transaction; agents never execute it. The referrer and its fee-withdraw
    signer is the Squads vault in `CANTLE_TREASURY`.
- **Origination fee.** Every borrow, on both protocols, appends an SPL
  `transferChecked` of `CANTLE_BORROW_FEE_BPS` (default 10 bps) of the
  borrowed amount, in the borrowed mint, from the user's ATA for that mint
  to the treasury ATA for that mint, in the same transaction as the borrow
  and after it.
  - Compute it in bigint: `fee = borrowAtomic * bps / 10_000n`, rounded
    down. A fee of `0n` adds no instruction.
  - The fee comes out of the borrowed amount: the new debt is `borrowAtomic`
    and the user receives `borrowAtomic - fee`. The preview shows the
    borrow amount, the fee, and the net received on separate lines.
  - The fee is disabled (no instruction, no line, one warning naming the
    mint and reason) when the treasury ATA for the borrowed mint does not
    exist or is frozen, or when the mint is a Token-2022 mint with a
    transfer hook program, a non-zero active transfer fee, a pause,
    non-transferability, or an extension area that can't be parsed.
  - The fee instruction counts toward `MAX_TX_BYTES`. If it pushes the
    transaction over 1232 bytes, split (setup vs lending) so the borrow and
    its fee stay in the same transaction.
- **Swap platform fee.** Swaps use Jupiter Metis: `/quote` with
  `platformFeeBps = CANTLE_SWAP_FEE_BPS` (default 20 bps), then
  `/swap-instructions` (not `/swap`) with `feeAccount` set to the treasury
  ATA for the fee mint. Cantle composes the v0 transaction from the returned
  instructions with its own compute-budget ixs. If that ATA does not
  exist, quote with no platform fee rather than failing. **Jupiter Ultra is
  forbidden**: its `/execute` broadcasts on Jupiter's side, which bypasses
  the Signing_Path and `sendAndConfirm`.
- **Disclosure.** Every transaction preview lists each Cantle fee and each
  venue fee as its own line, with the amount, before the user signs.
- **Tests.** Fee math (bps → atomic, rounding, zero and disabled cases) has
  `bun test` coverage.

## Pre-build checks

- **Sanctions screening.** Before building any transaction, the server
  screens the wallet with the Chainalysis Sanctions API
  (`CHAINALYSIS_API_KEY`). A flagged wallet gets a refusal and no
  transaction. When the key is unset, skip the check and log a warning.
- **Geo.** Build routes enforce the jurisdiction rules in `single-app.md`
  themselves, because the proxy matcher skips `/api`.
- **Priority fee.** Production build routes estimate with
  `resolvePriorityFee` (which ends in `clampPriorityFee`), not the
  floor-only `clampPriorityFee(null, …)` used by the spike.
