---
inclusion: fileMatch
fileMatchPattern: "seeker/{lib/kamino,lib/jupiter,lib/borrow,lib/solana,scripts}/**"
---

# Protocol integration: Kamino & Jupiter Lend

Both protocols produce the same output shape: a `BuiltTransaction` (base64
v0 wire tx + `blockhash`/`lastValidBlockHeight`) that flows through the one
Signing_Path (`lib/privy/sign.ts`). Never branch signing logic by protocol.

## Kamino

- **Market:** `KAMINO_XSTOCKS_MARKET = "5wJeMrUYECGq41fxRESKALVcHnNX26TAWy4W98yULsua"`.
- **USDC reserve:** `"97zoywd8mPZsGTg8q1wdD2Wgkdrs2tqusp1Qqcxbyj7E"`.
- **LUT:** `KAMINO_XSTOCKS_MARKET_LUT` (from `lib/kamino/reserves.ts`), used to
  compress the v0 message.
- **klend-sdk usage** (only in `lib/kamino/sdk.ts`): `KaminoMarket.load`,
  `getCurrentLedgerInstant(rpc)`, a noop signer via `createNoopSigner`, then
  `KaminoAction.buildDepositAndBorrowTxns` (or `buildBorrowTxns` when
  `collateralAtomic === 0n`) with `useV2Ixs: true`, `includeAtaIxs: true`, and
  `obligation: new VanillaObligation(PROGRAM_ID)`.
- **kit-v2 boundary:** klend-sdk 12.0.0 depends on `@solana/kit@^2.3.0`
  nested. The app-level kit is 5.5.1. `lib/kamino/sdk.ts` is the *only* file
  that imports `@solana/kit-v2` (the `npm:@solana/kit@2.3.0` alias) or
  `@kamino-finance/klend-sdk`. Never import either from another module.
- **Referrer:** pass `referrer: some(address(REFERRER))` in the
  `Build*TxnsProps`. It only takes effect on the user's first action (their
  `UserMetadata` init) and can't be changed after. Fee accrual needs a
  `ReferrerTokenState` per reserve; klend-sdk exposes
  `buildWithdrawReferrerFeeTxns` for claiming. ⚠ the exact init-helper name
  and whether referrer fees apply in the xStocks market are unconfirmed — see
  `docs/integrations/kamino.md`.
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
  referral field). Status is open — see `docs/integrations/jupiter-lend.md`.
  `NEXT_PUBLIC_JUPITER_REFERRER` stays reserved and unused.

## Shared conventions

- On-chain amounts are always bigint atomic units. Floats are display-only
  (`lib/decimal.ts`, `lib/format.ts`).
- Every builder prepends compute-budget ixs (`lib/solana/compute-budget.ts`)
  before any protocol instruction.
- Storage keys for client-side position caches use the `seeker:` prefix
  (e.g. `seeker:borrow:<wallet>:<vaultId>`), never `aeras:`.
