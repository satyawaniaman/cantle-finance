# Jupiter Lend integration

## Packages (Pinned_Versions)

| Package             | Version | Notes                                                                                                                                                                                      |
| ------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@jup-ag/lend-read` | 0.0.14  | On-chain reads only. Depends on `@solana/kit@^5.0.0` and `@solana/web3.js@^1.98.0` — satisfied by the app-level `@solana/kit@5.5.1` and `@solana/web3.js@1.98.4`. Never imports `/borrow`. |
| `@jup-ag/lend`      | 0.3.0   | Tx building, subpath `/borrow`. Depends only on `@solana/web3.js@^1.98.4` and anchor `0.31` — no `@solana/kit` dependency at all. `getOperateIx` is exported from `@jup-ag/lend/borrow`.   |

Reads and writes stay on separate SDKs: `lend-read` never imports `/borrow`, and `lib/jupiter/borrow.ts` (the builder) never re-implements a read that `lend-read` already provides.

## Endpoints and addresses

- **Vaults API (Jupiter_Vaults_API):** `GET https://api.jup.ag/lend/v1/borrow/vaults`. Live check: `scripts/jupiter-vaults-check.mts` (`bun run check:jupiter`).
- **Vault registry:** `XSTOCK_BORROW_VAULTS` in `lib/jupiter/borrow.ts`, IDs 77–80 — TSLAx, SPYx, QQQx, NVDAx, all paired to USDC (the 4 Launch_Tickers whose `protocols` includes `"jupiter"`). JupUSD-paired vaults (81–84) and vaults for tickers with no Jupiter listing are out of scope.
- **Market:** `getCurrentPosition` and `getOperateIx` both require an explicit `market: "main" | "ethena" | "galaxy"`. Cantle only ever passes `"main"`.

## SDK semantics

Single entry point for every collateral/debt operation: `getOperateIx` from `@jup-ag/lend/borrow`.

```ts
const { ixs, addressLookupTableAccounts, nftId } = await getOperateIx({
  vaultId,
  positionId,
  colAmount,
  debtAmount,
  connection,
  signer,
})
```

- `colAmount`/`debtAmount` are `BN`. Positive = deposit/borrow, negative = withdraw/repay, `0` = no change.
- `positionId: 0` creates a new position and does the first operation in one tx; the returned `nftId` is the new position's id.
- Borrow txs are v0 with address lookup tables.

## Position NFT discovery

Each position is an NFT minted to the user, one per (user, vault). `findExistingNftId` / `fetchPositionState` in `lib/jupiter/borrow.ts` look up an existing position NFT before building an operate tx, so a repeat borrow reuses it instead of minting a new one.

## Rate basis (Req 2.5, 10.4)

`borrowRate` from the vaults API is nominal bps, not an APY. `parseLiveVault` converts it with continuous compounding:

```ts
borrowRateAnnual = Math.expm1(bps / 10_000)
```

Never compare this raw nominal-bps value directly against Kamino's `borrowApy`, which is already an APY — see `solana-tx-rules.md`.

## Operate vs liquidate oracle price (Req 2.4)

The vault response exposes `oraclePrice`, `oraclePriceOperate`, and `oraclePriceLiquidate`. Size a borrow using `oraclePriceOperate`. `oraclePriceLiquidate` is the harsher price used only for liquidation math — mixing the two under- or over-sizes the borrow relative to what the protocol will actually allow.

## Referrer/referral status: not supported (open)

`@jup-ag/lend@0.3.0`'s `OperateParams` (consumed by `getOperateIx`) has no referral or referrer field. Jupiter's referral program docs cover Swap, Trigger, Ultra, and the Offerbook product — not the Lend vault borrow flow.

Sources checked:

- The installed 0.3.0 typings (`OperateParams`, `getOperateIx`).
- `developers.jup.ag/docs/lend`
- `hub.jup.ag/docs/tool-kits/referral-program`
- `docs.jup.ag/user-docs/earn/offerbook/affiliate-and-referrals`

**Status:** not supported (open). Action: ask the Jupiter team. `NEXT_PUBLIC_JUPITER_REFERRER` stays reserved in the env schema and unused until this changes. Follow-up tracked in the `seeker-referrals-revenue` roadmap spec (`docs/roadmap.md`).

## RPC needs

`getOperateIx` and the read helpers issue several RPC calls while building instructions — a paid RPC (Helius, see `docs/integrations/helius.md`) is required; public mainnet RPC will rate-limit.

## Browser bundling

`@jup-ag/lend` pulls in `@coral-xyz/anchor` and `@solana/web3.js@1`. Anchor sometimes needs `Buffer` polyfilled in a Next.js client bundle. If `/spike`'s "Build in browser" button throws `Buffer is not defined`, add the `buffer` polyfill import in `instrumentation-client.ts` (Req 11.6) — see `docs/integrations/compat-spike.md` for whether this was actually needed.

## Ported_Modules

`lib/jupiter/xstocks.ts` (registry), `lib/jupiter/borrow.ts` (`XSTOCK_BORROW_VAULTS`, `parseLiveVault`, `findExistingNftId`, `fetchPositionState`, `buildOperateTx`). See `tasks.md` 15.1 for the exact port diff from Aeras.

## Fallback if the SDK doesn't bundle (Req 11.6)

1. First: server-only `@jup-ag/lend`, no client-side import.
2. If that fails: the Jupiter Lend REST API described at `developers.jup.ag/docs/lend/api-vs-sdk` (the Borrow REST surface was marked "Soon" as of the Aeras integration; re-check its status before relying on it).
3. See `docs/integrations/compat-spike.md` for the actual go/no-go result and which fallback (if any) was applied.
