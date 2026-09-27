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
