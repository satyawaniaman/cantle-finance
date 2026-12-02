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

- **klend-sdk is server-only.** It must never be imported from a client component. `dist/utils/signer.js` does a bare `require('fs')` in `parseKeypairFile`, which Turbopack can't resolve, so the package is listed in `serverExternalPackages` in `next.config.ts` (keep it there — removing it re-breaks `next build`). Build Kamino transactions in a route handler. Confirmed by the compat spike — see `docs/integrations/compat-spike.md`.
- **kit-v2 boundary.** `lib/kamino/sdk.ts` is the only file that imports `@kamino-finance/klend-sdk` or `@solana/kit-v2`. Mixing kit 2.x and kit 5.x `Address`/`Signer` types elsewhere causes hard-to-read type errors — cast at the boundary if needed and record the cast. (The spike needed no casts: the alias lines up with klend's nested kit 2.3.0.)
- **A borrow-only first position fits in one tx** (626 bytes, including `InitUserMetadata`/`InitObligation`/`InitObligationFarmsForReserve`). The split-tx path in `lib/kamino/sdk.ts` hasn't triggered yet; deposit-and-borrow is unmeasured.
- **`scopeRefreshConfig` is not needed for the USDC borrow reserve** — `RefreshReserve` returned a live price with it `undefined`. Unverified for the xStock collateral reserves.
- **`currentLedgerInstant` is required.** `getCurrentLedgerInstant(rpc)` must be awaited before calling `buildDepositAndBorrowTxns`/`buildBorrowTxns`. There is no default.
- **Rate basis.** `borrowApy` from klend-sdk is already an APY — display it as-is. Don't apply any bps→APY conversion (that's a Jupiter-only step; see `solana-tx-rules.md`).
- **Operate vs liquidate oracle price.** This distinction is Jupiter-specific (Kamino's reserve metrics don't expose a separate "operate" price the way Jupiter vaults do), but when sizing any comparison UI, don't mix a Kamino price snapshot with a Jupiter liquidation-price snapshot.
- ✅ Resolved: the props interface and export names were confirmed against the installed 12.0.0 typings in task 16.1, and the compat spike then simulated the result on mainnet — every Kamino instruction up to `BorrowObligationLiquidityV2` resolved and succeeded (see `docs/integrations/compat-spike.md`).

## Kamino Main market

- **Market:** `KAMINO_MAIN_MARKET = "7u3HeHxYDLhnCoErrtycNokbQYbWGzLs6JSDqGAv5PfF"` ("SOL/BTC Market", `isPrimary: true`).
- **LUT:** `KAMINO_MAIN_MARKET_LUT = "FGMSBiyVE8TvZcdQnZETAAKw28tkQJ2ccZy6pyp95URb"`.
- Both read from `GET https://api.kamino.finance/v2/kamino-market` on 2026-10-29.
- The market has 58 reserves. Cantle registers the 12 below: max LTV > 0 and supply ≥ $3M, plus the canonical stables. The other three USDC reserves (near-zero supply), reserves with max LTV 0 (JLP, EURC, JUP, FDUSD, USD1, …), and the small LSTs are left out. A user's obligation leg on an unregistered reserve is still read, priced, and counted in the health factor; it is read-only in the UI.

Live values read 2026-10-29 (`/kamino-market/{market}/reserves/metrics` + `Reserve.decode`). Decimals and token program are read live by `check:kamino`, not stored.

| Symbol | Group   | Reserve                                        | Mint                                           | Max LTV | Supply USD |
| ------ | ------- | ---------------------------------------------- | ---------------------------------------------- | ------- | ---------- |
| SOL    | main    | `d4A2prbA2whesmvHaL88BH6Ewn5N4bTSU2Ze8P6Bc4Q`  | `So11111111111111111111111111111111111111112`  | 0.74    | 244.3M     |
| USDC   | stables | `D6q6wuQSrifJKZYpR1M8R4YawnLDtDsMmWM1NbBmgJ59` | `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` | 0.80    | 132.9M     |
| USDT   | stables | `H3t6qZ1JkguCNTi9uzVKqQ7dvt2cum4XiXWom6Gn5e5S` | `Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB` | 0.80    | 11.7M      |
| USDG   | stables | `ESCkPWKHmgNE7Msf77n9yzqJd5kQVWWGy3o5Mgxhvavp` | `2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH` | 0.80    | 43.5M      |
| PYUSD  | stables | `2gc9Dm1eB6UgVYFBUN9bWks6Kes9PbWSaPaa9DqyvEiN` | `2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo` | 0.80    | 31.1M      |
| USDS   | stables | `BHUi32TrEsfN2U821G4FprKrR4hTeK4LCWtA3BFetuqA` | `USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA`  | 0.80    | 3.0M       |
| cbBTC  | main    | `37Jk2zkz23vkAYBT66HM2gaqJuNg2nYLsCreQAVt5MWK` | `cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij`  | 0.79    | 52.2M      |
| ETH    | main    | `febGYTnFX4GbSGoFHFeJXUHgNaK53fB23uDins9Jp1E`  | `7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs` | 0.75    | 3.3M       |
| JITOSOL | lsts   | `EVbyPKrHG6WBfm4dLxLMJpUDY43cCAcHSpV3KYjKsktW` | `J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn` | 0.65    | 99.4M      |
| JupSOL | lsts    | `DGQZWCY17gGtBUgdaFs1VreJWsodkjFxndPsskwFKGpp` | `jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v`  | 0.65    | 46.5M      |
| MSOL   | lsts    | `FBSyPnxtHKLBZ4UeeUyAnbtFuAmTHLtso9YtsqRDRWpM` | `mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So`  | 0.65    | 14.3M      |
| dSOL   | lsts    | `StGKGcLQoTsWzQ1tFY2bWqrdiuBhqdFE4niiAutQxQB`  | `Dso1bDeDjCQxTrWHqUUi63oBvV7Mdm6WaobLbQ7gnPQ`  | 0.65    | 189.1M     |

Max LTV and supply move with the market; the table records the 2026-10-29 read that chose the list.

## Referrer

- **Live `referralFeeBps`:** **0** on the Main market and **0** on the xStocks market (`LendingMarket.decode` of `getAccountInfo` on `api.mainnet-beta.solana.com`, 2026-10-29). Market owner (both): `24LjDBukaUSHgPowcF2wY1XscnhChcBUDETN2UhBZMMT`. The referrer earns nothing until Kamino raises it; `bun run check:referrer` re-reads it.
- **Venue origination fee:** `originationFeeSf = 0` on every reserve read (USDC, SOL, USDT, cbBTC, JITOSOL in Main; USDC, TSLAx in xStocks).
- **First-init-only:** the referrer only takes effect when the user's `UserMetadata` is first initialized — the setup instructions of their _first_ action on the market. A user cannot change their referrer afterward.
- **Rule (`solana-tx-rules.md`, "Kamino referrer"):** read `UserMetadata` first. If it exists, pass `none()` so klend uses the stored referrer. Pass `referrer: some(address(REFERRER))` only when there is no `UserMetadata`, `CANTLE_TREASURY` is valid, and Cantle's `ReferrerTokenState` exists for every reserve the action touches. Never pass a referrer different from the stored one.
- **Why the state check:** with a referrer set and its `ReferrerTokenState` missing, klend unshifts `initReferrerTokenState` into the user's `setupIxs`, so the user would pay the rent (installed `dist/classes/action.js`). Cantle never inits its own referrer state in a user tx; `scripts/kamino-referrer-init.mts` builds those init txs unsigned for an ops payer.
- **Helpers in 12.0.0:** `initReferrerTokenState`, `referrerTokenStatePda`, `buildWithdrawReferrerFeeTxns`, `getAllReferrerFeesCumulative`, `getReferrerFeesUnclaimed`.
- **Signer:** the referrer and its fee-withdraw signer is the Squads vault in `CANTLE_TREASURY`. `scripts/kamino-withdraw-referrer-fees.mts` only builds an unsigned tx for a Squads proposal.
- `NEXT_PUBLIC_KAMINO_REFERRER` (client env) carries the referrer address when set.

## Jupiter Lend referral (cross-reference)

Jupiter Lend referral/referrer support is **not supported (open)** as of `@jup-ag/lend@0.3.0`. Full write-up, including the four sources checked, is in `docs/integrations/jupiter-lend.md`.

## Fallback if the SDK doesn't bundle (Req 11.6)

1. First: server-only klend-sdk via `serverExternalPackages: ["@kamino-finance/klend-sdk"]` in `next.config.ts`, with no client-side import at all.
2. If that fails: the Kamino KTX REST API (`https://api.kamino.finance/ktx/documentation/json`), which returns a compiled but unsigned transaction. The Signing_Path (`lib/privy/sign.ts`) already accepts foreign-built wire bytes, so it needs no branching to consume a KTX-built tx.
3. See `docs/integrations/compat-spike.md` for the actual go/no-go result and which fallback (if any) was applied.
