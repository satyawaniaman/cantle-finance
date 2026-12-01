---
inclusion: fileMatch
fileMatchPattern: "seeker/{lib/kamino,lib/jupiter,lib/borrow,lib/solana,lib/swap,lib/token,lib/fees,lib/stocks,app/api,scripts}/**"
---

# Protocol integration: Kamino, Jupiter, Streamflow

Except for the tokenized-stock Swap V2 meta path documented below, every
protocol produces the same output shape: a `BuiltTransaction` (base64 v0 wire
tx + `blockhash`/`lastValidBlockHeight`) that flows through the one
Signing_Path (`lib/privy/sign.ts`). Never branch signing logic by protocol
inside that composed-transaction path.

## Kamino

- **Markets at launch:** the xStocks market below and the Kamino **Main**
  market (`7u3HeHxYDLhnCoErrtycNokbQYbWGzLs6JSDqGAv5PfF`, LUT
  `FGMSBiyVE8TvZcdQnZETAAKw28tkQJ2ccZy6pyp95URb`, both verified live on
  2026-10-29 from `api.kamino.finance/v2/kamino-market`). Each market has
  its own registry entry, reserve list, and LUT.
- **Actions:** deposit, withdraw, borrow, repay, deposit+borrow, and
  repay+withdraw, all built server-side in `lib/kamino/sdk.ts` with
  `KaminoAction` builders, for both markets.
- **xStocks market:** `KAMINO_XSTOCKS_MARKET = "5wJeMrUYECGq41fxRESKALVcHnNX26TAWy4W98yULsua"`.
- **USDC reserve:** `"97zoywd8mPZsGTg8q1wdD2Wgkdrs2tqusp1Qqcxbyj7E"`.
- **LUT:** `KAMINO_XSTOCKS_MARKET_LUT` (from `lib/kamino/reserves.ts`), used to
  compress the v0 message.
- **klend-sdk usage** (only in `lib/kamino/sdk.ts`): `KaminoMarket.load`,
  `getCurrentLedgerInstant(rpc)`, a noop signer via `createNoopSigner`, then
  `KaminoAction.buildDepositAndBorrowTxns` (or `buildBorrowTxns` when
  `collateralAtomic === 0n`) with `useV2Ixs: true`, `includeAtaIxs: true`, and
  `obligation: new VanillaObligation(PROGRAM_ID)`.
- **kit-v2 boundary:** klend-sdk 12.0.0 depends on `@solana/kit@^2.3.0`
  nested. The app-level kit is 5.5.1. `@solana/kit-v2` (the
  `npm:@solana/kit@2.3.0` alias) is imported only by `lib/kamino/sdk.ts` and
  `lib/solana/rpc.ts` (`createMeteredRpcV2`). `@kamino-finance/klend-sdk` is
  imported only by `lib/kamino/sdk.ts`. Never import either from another
  module.
- **Referrer:** the rule is in `solana-tx-rules.md`, "Kamino referrer". In
  short: read the user's `UserMetadata` first; if it exists pass `none()`
  (klend uses the stored referrer). Pass `referrer: some(address(REFERRER))`
  only when there is no `UserMetadata` and Cantle's `ReferrerTokenState`
  exists for every reserve the action touches. Never pass a referrer that
  differs from the stored one, and never init Cantle's `ReferrerTokenState`
  in a user tx (klend would add `initReferrerTokenState` to the user's
  setup and charge the user rent). Live `referralFeeBps` is 0 on both
  markets (2026-10-29). klend-sdk 12.0.0 exposes `initReferrerTokenState`,
  `referrerTokenStatePda`, `buildWithdrawReferrerFeeTxns`,
  `getAllReferrerFeesCumulative`, and `getReferrerFeesUnclaimed`; ops
  scripts use them to build unsigned txs for the Squads vault
  (`CANTLE_TREASURY`).
- **Reserves registry:** `lib/kamino/reserves.ts` holds the 10 collateral
  reserves (`KAMINO_ALLOWED_RESERVES`) matching the Launch_Tickers. Keep it in
  sync with the live market — see `write-live-check-script` and
  `check:kamino`.
- **Tx size:** if the wire tx exceeds `MAX_TX_BYTES` (1232), split into a
  setup tx and a lending tx, each with its own compute-budget ixs.

## Jupiter Lend

- **Reads vs writes:** `@jup-ag/lend-read` is for on-chain reads (kit 5,
  web3.js v1). `@jup-ag/lend` (subpath `/borrow`) is for building
  transactions (web3.js v1 only, anchor 0.31). Don't cross the two — reads
  never import `/borrow`, and the builder never re-implements a read that
  `lend-read` already provides.
- **Vaults API:** `https://api.jup.ag/lend/v1/borrow/vaults`. Live check:
  `scripts/jupiter-vaults-check.mts` / `bun run check:jupiter`.
- **Vault registry:** `XSTOCK_BORROW_VAULTS` in `lib/jupiter/borrow.ts`, one
  entry per Launch_Ticker whose `protocols` includes `"jupiter"` (4 of 10 at
  launch). Keep ids, `collateralMint`, and the borrow mint (`USDC_MINT`) in
  sync with the live API.
- **`market: "main"`:** `getCurrentPosition` and `getOperateIx` require an
  explicit `market` of `"main" | "ethena" | "galaxy"`. Cantle only ever
  passes `"main"`.
- **Position NFT discovery:** `findExistingNftId` / `fetchPositionState` in
  `lib/jupiter/borrow.ts` look up the user's existing position NFT before
  building an operate tx, so a repeat borrow reuses it instead of minting a
  new one.
- **Rate basis:** vault `borrowRate` is nominal bps, not APY. Convert with
  `Math.expm1(bps / 1e4)` before comparing to Kamino's `borrowApy` — see
  `solana-tx-rules.md`.
- **Referrer:** not supported by `@jup-ag/lend@0.3.0` (`OperateParams` has no
  referral field; 0.4.0 has none either). `NEXT_PUBLIC_JUPITER_REFERRER`
  stays reserved and unused. Cantle's revenue on Jupiter Lend borrows is the
  appended origination fee (`solana-tx-rules.md`, "Revenue fees").
- **Lifecycle:** `buildOperateTx` covers deposit, borrow, repay, and
  withdraw through signed deltas (`getMaxSentinels` for "max").
- **Earn (jlUSDC):** deposit and withdraw through `@jup-ag/lend/earn`. The
  installed 0.3.0 typings (`dist/earn/index.d.mts`) export `getDepositIxs`,
  `getWithdrawIxs`, `getRedeemIxs`, `getLendingTokens`,
  `getLendingTokenDetails`, `getUserLendingPositionByAsset`, `MAX_DEPOSIT`,
  and `MAX_WITHDRAW`. Pass `market: "main"`.

## Jupiter Swap (ordinary tokens)

- Plain `fetch` against the Metis `/quote` and `/swap-instructions`
  endpoints (not `/swap`). Cantle composes the v0 transaction from the
  returned instructions and LUTs, prepends its own compute-budget ixs, and
  sends it through the Signing_Path.
- Platform fee via `platformFeeBps` and `feeAccount`
  (`solana-tx-rules.md`, "Revenue fees"). Never Jupiter Ultra for ordinary
  token swaps.

## Tokenized stocks

- **Registry is the only mint source.** A stock mint or contract comes only
  from the committed stock registry (`lib/stocks/registry.data.ts`, produced
  by the sync script); users never paste a mint. A variant is counted,
  quoted, or routed only when it is on the issuer's official list and its
  on-chain fingerprint matches. Impostors and mismatches get reasons and are
  never routed.
- **Verified-only execution.** `executable` means `chain === "solana"` and
  `status === "verified"`. Non-Solana variants are display/compare rows only.
- **Token-2022, per-issuer decimals.** Every executable Solana stock variant
  is a Token-2022 mint. Decimals are read per mint and differ by issuer (at
  the Wave 0 sign-off: xStocks 8, Ondo 9, Backpack 6); never assume 8.
- **ScaledUiAmount is the share unit.** Real shares are
  `atomic / 10^decimals × multiplier` using the mint's live
  ScaledUiAmountConfig. Honour `newMultiplierEffectiveTimestamp`: before that
  timestamp use `multiplier`; once it passes use `newMultiplier`. Parse the
  decimal string to bigint scaled 1e18 for math; floats are display only.
- **Hybrid execution by `executionKind`.** The variant's Jupiter Data API
  `executionKind` selects the path. `pool` variants use the Metis-style build
  path: raw instructions from maintained Swap V2 `/build` (or legacy v1 only
  if Wave 1 cannot use V2), composed by Cantle into a v0 transaction with its
  own compute-budget instructions, then signed and landed through the normal
  Signing_Path and `sendAndConfirm` rules. `rfq` variants use Jupiter's Swap
  V2 meta-aggregator (`/order` + `/execute`), where JupiterZ RFQ liquidity
  lives. JupiterZ is in scope only inside Jupiter's own Swap API; direct
  DFlow/Titan/OKX integrations remain out of scope.
- **Meta-path landing exception.** The `/order` + `/execute` path returns an
  assembled transaction and Jupiter manages landing. For that path only,
  Cantle does not compose the transaction, does not prepend its own
  compute-budget/priority-fee instructions, and does not confirm by blockhash
  + `lastValidBlockHeight` through `sendAndConfirm`; this is the deliberate
  exception to `solana-tx-rules.md`. RFQ fills are firm quotes
  (`slippageBps: 0`) and may be gasless. The build path follows the
  blockhash, priority-fee, size, and confirmation rules in full. Sanctions
  screening, user-as-required-signer assertion, user signature, and fee
  disclosure still apply to both paths; ordinary composed transactions also
  keep the stricter user-as-fee-payer assertion.
- **Meta-path fees.** Jupiter's verified Swap V2 referral mechanics require
  a referral-program account, `referralFee` between 50 and 255 bps, a
  referral token account for Jupiter's chosen fee mint, and give Jupiter a
  20% share of the integrator fee. That cannot represent Cantle's configured
  20 bps swap fee, so RFQ/meta stock trades currently charge **no Cantle
  platform fee**. Jupiter's own total order fee (`feeBps`/`feeMint`,
  including any gasless-support recoup) is recomputed in that mint and shown
  as a venue-fee line. Pool/build-path stock trades keep the locked Cantle
  fee rule: buys in the input mint, sells in the output mint.
- **Route comparison is by real shares.** Best-shares auto-select compares
  variants across both pipelines after price impact and fees; the UI never
  exposes which pipeline a route uses.

## Streamflow staking

- `$CANTLE` staking (stake, unstake, claim) uses Streamflow staking pools
  through `@streamflow/staking` (exact pin). Built transactions go through
  the Signing_Path like every other transaction.
- Gated on `NEXT_PUBLIC_CANTLE_MINT` and `NEXT_PUBLIC_CANTLE_STAKE_POOL`.

## Shared conventions

- On-chain amounts are always bigint atomic units. Floats are display-only
  (`lib/decimal.ts`, `lib/format.ts`).
- Every builder prepends compute-budget ixs (`lib/solana/compute-budget.ts`)
  before any protocol instruction.
- Storage keys for client-side position caches use the `seeker:` prefix
  (e.g. `seeker:borrow:<wallet>:<vaultId>`), never `aeras:`.
