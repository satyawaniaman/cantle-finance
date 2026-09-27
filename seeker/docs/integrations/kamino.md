# Kamino integration

## Packages (Pinned_Versions)

| Package                                          | Version | Notes                                                                                                                                                                                                                                                                    |
| ------------------------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@kamino-finance/klend-sdk`                      | 12.0.0  | Reads and tx building. Depends on `@solana/kit@^2.3.0` and `@solana/compat@^2.3.0` (nested) — see kit-v2 boundary below.                                                                                                                                                 |
| `@solana/kit-v2` (alias `npm:@solana/kit@2.3.0`) | 2.3.0   | Used only inside `lib/kamino/sdk.ts` so its `Address`/`TransactionSigner` types line up with klend-sdk's nested kit 2.x. Never imported anywhere else, except the metered-RPC factory in `lib/solana/rpc.ts` (`createMeteredRpcV2`), which is the one allowed exception. |

## Addresses and endpoints

- **Market:** `KAMINO_XSTOCKS_MARKET = "5wJeMrUYECGq41fxRESKALVcHnNX26TAWy4W98yULsua"`.
- **USDC reserve:** `"97zoywd8mPZsGTg8q1wdD2Wgkdrs2tqusp1Qqcxbyj7E"`.
- **LUT:** `KAMINO_XSTOCKS_MARKET_LUT`, defined in `lib/kamino/reserves.ts`, used to compress the v0 message via `fetchAddressesForLookupTables`.
- **Reserve metrics (read):** `GET https://api.kamino.finance/kamino-market/{KAMINO_XSTOCKS_MARKET}/reserves/metrics`, consumed by `scripts/kamino-reserves-check.mts` (`bun run check:kamino`).
- **Collateral reserves:** the 10 Launch_Ticker reserves live in `lib/kamino/reserves.ts` (`KAMINO_ALLOWED_RESERVES`). Keep them in sync with the live market — see `.kiro/skills/write-live-check-script/SKILL.md` and `.kiro/skills/add-xstock-or-market/SKILL.md`.

## Builder flow (`lib/kamino/sdk.ts`, `buildKaminoBorrow`)

1. `rpc = createMeteredRpcV2(rpcUrl, …)` (kit-v2, metered).
2. `market = await KaminoMarket.load(rpc, address(KAMINO_XSTOCKS_MARKET), DEFAULT_RECENT_SLOT_DURATION_MS)`.
3. `ledger = await getCurrentLedgerInstant(rpc)` — **required**, not optional, by the 12.0.0 API.
4. `owner = createNoopSigner(address(args.owner))`.
5. `KaminoAction.buildDepositAndBorrowTxns({ kaminoMarket, amount, reserveAddress, owner, obligation: new VanillaObligation(PROGRAM_ID), useV2Ixs: true, includeAtaIxs: true, referrer: args.referrer ? some(address(args.referrer)) : none(), currentLedgerInstant: ledger, … })`. Use `buildBorrowTxns` when `collateralAtomic === 0n`.
6. Compute-budget ixs go first: `[...kitComputeBudgetIxs, ...action.setupIxs, ...action.lendingIxs, ...action.cleanupIxs]`.
7. Build the v0 message with kit v2 (`createTransactionMessage`), set fee payer and blockhash lifetime (keep `lastValidBlockHeight`), compress with `action.luts` plus `KAMINO_XSTOCKS_MARKET_LUT`, `compileTransaction`, `getBase64EncodedWireTransaction`.
8. Split into a setup tx and a lending tx if the wire size exceeds `MAX_TX_BYTES` (1232).

Ported_Modules this depends on: `lib/kamino/reserves.ts`, `lib/solana/rpc.ts`, `lib/solana/compute-budget.ts`, `lib/solana/tx-bytes.ts`.

## Pitfalls

- **kit-v2 boundary.** `lib/kamino/sdk.ts` is the only file that imports `@kamino-finance/klend-sdk` or `@solana/kit-v2`. Mixing kit 2.x and kit 5.x `Address`/`Signer` types elsewhere causes hard-to-read type errors — cast at the boundary if needed and record the cast.
- **`currentLedgerInstant` is required.** `getCurrentLedgerInstant(rpc)` must be awaited before calling `buildDepositAndBorrowTxns`/`buildBorrowTxns`. There is no default.
- **Rate basis.** `borrowApy` from klend-sdk is already an APY — display it as-is. Don't apply any bps→APY conversion (that's a Jupiter-only step; see `solana-tx-rules.md`).
- **Operate vs liquidate oracle price.** This distinction is Jupiter-specific (Kamino's reserve metrics don't expose a separate "operate" price the way Jupiter vaults do), but when sizing any comparison UI, don't mix a Kamino price snapshot with a Jupiter liquidation-price snapshot.
- ⚠ The exact props interface for `buildDepositAndBorrowTxns` and its export names were not re-verified against the installed 12.0.0 typings as of this doc. Confirm at the `lib/kamino/sdk.ts` implementation task (T13 / task 16.1).

## Referrer

- Set through klend-sdk by passing `referrer: some(address(REFERRER))` in the `Build*TxnsProps` (design §12, Req 5.4).
- **First-init-only caveat:** the referrer only takes effect when the user's `UserMetadata` is first initialized — i.e. the setup instructions of their _first_ action on the market. A user cannot change their referrer afterward.
- **Fee accrual:** for referrer fees to accrue, the referrer needs a `ReferrerTokenState` per reserve. klend-sdk exposes `buildWithdrawReferrerFeeTxns` for claiming accrued fees.
- ⚠ Unconfirmed: the exact `ReferrerTokenState` init helper name, and whether referrer fees are enabled at all in the xStocks market. Both need confirming before the `seeker-referrals-revenue` roadmap spec (see `docs/roadmap.md`).
- `NEXT_PUBLIC_KAMINO_REFERRER` (client env) carries the referrer address when set.

## Jupiter Lend referral (cross-reference)

Jupiter Lend referral/referrer support is **not supported (open)** as of `@jup-ag/lend@0.3.0`. Full write-up, including the four sources checked, is in `docs/integrations/jupiter-lend.md`.

## Fallback if the SDK doesn't bundle (Req 11.6)

1. First: server-only klend-sdk via `serverExternalPackages: ["@kamino-finance/klend-sdk"]` in `next.config.ts`, with no client-side import at all.
2. If that fails: the Kamino KTX REST API (`https://api.kamino.finance/ktx/documentation/json`), which returns a compiled but unsigned transaction. The Signing_Path (`lib/privy/sign.ts`) already accepts foreign-built wire bytes, so it needs no branching to consume a KTX-built tx.
3. See `docs/integrations/compat-spike.md` for the actual go/no-go result and which fallback (if any) was applied.
