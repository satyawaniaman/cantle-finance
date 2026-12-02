# Compat spike: Kamino + Jupiter Lend in one Next.js build

Run date: 2026-09-29. Branch `foundation`, task 20.3. Next 16.3.4, Turbopack, bun 1.3.11.

**Verdict: GO for both SDKs.** Kamino needs fallback 1 (server-only via `serverExternalPackages`); Jupiter needs no fallback at all.

## Resolved versions

Read from the installed tree (`node_modules/*/package.json`), not from `package.json`'s declared pins.

| Package | Declared pin | Resolved | Notes |
|---|---|---|---|
| `@solana/kit` | 5.5.1 | **5.5.1** | App-level kit. Satisfies lend-read `^5` and Privy `>=3.0.3`. |
| `@solana/kit-v2` | `npm:@solana/kit@2.3.0` | **2.3.0** | The alias resolves correctly under bun. Used only by `lib/kamino/sdk.ts` (plus `createMeteredRpcV2` in `lib/solana/rpc.ts`). |
| `@solana/compat` | 5.5.1 | **5.5.1** | |
| `@solana/web3.js` | 1.98.4 | **1.98.4** | |
| `@kamino-finance/klend-sdk` | 12.0.0 | **12.0.0** | |
| `@jup-ag/lend` | 0.3.0 | **0.3.0** | |
| `@jup-ag/lend-read` | 0.0.14 | **0.0.14** | |
| klend's nested `@solana/kit` | (transitive) | **2.3.0** | Not hoisted — klend keeps its own copy. |
| klend's nested `@solana/compat` | (transitive) | **2.3.0** | Same. |

**Overrides: none.** The two-kit-majors strategy from design.md works as designed: kit 5.5.1 at the app level, kit 2.3.0 nested under klend, no `overrides` block, no runtime clash between hoisted `@solana/*` subpackages. The `@solana/kit-v2` alias lines its `Address`/`TransactionSigner` brands up with klend's nested copy, so no boundary casts were needed.

`@solana-program/system`/`token`/`memo` were **not** needed (the conditional install in design.md §1 didn't trigger). The `buffer` polyfill was **not** needed either — see Jupiter below.

## Go / no-go scoring

Criteria are the five from design.md §9.

| # | Criterion | Kamino | Jupiter |
|---|---|---|---|
| 1 | Installs under `bun install --frozen-lockfile` | ✅ | ✅ |
| 2 | `bun run build` passes with the SDK in a server route **and** a client component | ❌ → ✅ with fallback 1 | ✅ |
| 3 | Builder returns ≥1 tx that `inspectWireTx` parses, `feePayer === owner`, ≤1232 bytes, CU-price ix present | ✅ | ✅ |
| 4 | Simulation shows only program-level errors caused by balances | ✅ | ✅ |
| 5 | Bytes pass through the Signing_Path up to the wallet prompt | ⏳ not verified | ⏳ not verified |

Criterion 1 is inherited: the lockfile is committed and CI runs `bun install --frozen-lockfile` on every PR. It was not re-run in this wave.

Criterion 5 needs a browser with a connected wallet, so it's a manual step on `/spike` ("Sign & send via Signing_Path"). The page and the button exist; neither protocol's bytes have actually reached a wallet prompt yet. This is the one open item from the spike.

## Criterion 2: the Kamino bundling failure and the fix

`bun run build` on Turbopack failed with:

```
./node_modules/@kamino-finance/klend-sdk/dist/utils/signer.js:7:43
Module not found: Can't resolve 'fs'
  const wallet = Buffer.from(JSON.parse(require('fs').readFileSync(path)));
```

The offending code is `parseKeypairFile`, a CLI-shaped helper Cantle never calls — but it sits in `dist/utils/index.js` → `dist/lib.js` → `dist/index.js`, so importing anything from klend-sdk drags it in. Turbopack reported the failure on three import traces at once: the App Route (`app/api/spike/build/route.ts`), the Client Component Browser bundle, and the Client Component SSR bundle (both via `app/(dev)/spike/spike-client.tsx`).

**Fallback 1 from design.md §9 applied, and it's sufficient:**

```ts
// next.config.ts
serverExternalPackages: ["@kamino-finance/klend-sdk"],
```

This keeps klend on Node's own `require` at runtime instead of asking Turbopack to bundle it, so `fs` resolves on the server. It fixes the App Route and SSR traces. The Client Component Browser trace was fixed by **dropping the Kamino client-side build path** from `spike-client.tsx` — `fs` cannot be polyfilled meaningfully in a browser, so klend-sdk is now genuinely server-only.

The KTX REST fallback (fallback 2) was **not** needed.

**Product impact: none.** Cantle's architecture is already "build on the server, sign on the client" (design.md Architecture). The client-side Kamino build was only ever a spike nice-to-have. The consequence to remember:

> `@kamino-finance/klend-sdk` and `@solana/kit-v2` must never be imported from a client component. `lib/kamino/sdk.ts` is server-only in practice, even though it carries no `server-only` import.

Jupiter is unaffected and still builds in both places, so `/spike`'s "Build in browser" button is Jupiter-only and disabled when Kamino is selected.

Build after the fix:

```
▲ Next.js 16.3.4 (Turbopack)
✓ Compiled successfully in 5.2s
Route (app)
┌ ○ /                   ├ ○ /_not-found
├ ƒ /api/spike/build    └ ○ /spike
```

Turbopack (the default) was enough. `--webpack` was never needed.

## Criterion 3: wire transactions

Both from `bun run spike:check` (`scripts/compat-spike-check.mts`), borrow-only (0 collateral, 1 USDC draw), TSLAx, against a public placeholder `SPIKE_WALLET_ADDRESS`.

| Protocol | txs | bytes | ixs | feePayer matches owner | CU-price ix |
|---|---|---|---|---|---|
| Kamino | **1** | 626 | 9 | ✅ | ✅ |
| Jupiter | **1** | 730 | 5 | ✅ | ✅ |

Both are well under `MAX_TX_BYTES` (1232). The CU-price ix is confirmed from the simulation logs, which show two `ComputeBudget111111111111111111111111111111` invocations (limit, then price) ahead of every protocol instruction in both txs — stronger evidence than `inspectWireTx`'s instruction count, which doesn't decode discriminators.

**Does a first-time Kamino user need 1 or 2 txs?** For **borrow-only: 1 tx, 626 bytes** — no split needed, even though that single tx carries the whole first-position setup (`InitUserMetadata`, `InitObligation`, `InitObligationFarmsForReserve`) plus `RefreshReserve`, `RefreshObligation`, and `BorrowObligationLiquidityV2`. The 606-byte headroom suggests deposit-and-borrow will also fit, but that path was **not** measured here (it needs a wallet holding the collateral). The split logic in `lib/kamino/sdk.ts` stays in place for it.

## Criterion 4: simulation

Both simulated with `sigVerify: false`, `replaceRecentBlockhash: true`. Both failed at the final protocol instruction, and in both cases the failure is a balance/state error, not account resolution or deserialization — which is the GO condition.

**Kamino** — `InstructionError: [8, Custom(6020)]`:

```
Instruction: InitUserMetadata                → success
Instruction: InitObligation                  → success
Instruction: InitObligationFarmsForReserve   → success
Instruction: RefreshReserve                  → success  (Token: USDC Price: 0.9999)
Instruction: RefreshObligation               → success
Instruction: BorrowObligationLiquidityV2     → ObligationDepositsEmpty (6020)
                                                "Obligation has no deposits to borrow against"
```

Everything resolved; it only refused to lend against zero collateral. That's the expected answer for a borrow-only tx on an empty obligation.

**Jupiter** — `InstructionError: [4, Custom(6000)]`:

```
Instruction: InitPosition  → success  (position NFT, ATAs, Metaplex metadata all created)
Instruction: Operate       → LibraryMathError (6000) at vaults/src/utils/operate.rs:236
```

`InitPosition` fully succeeded. `Operate` hit a math error because the request was a positive debt against zero collateral. Balance-driven, same as Kamino.

### Side finding: `scopeRefreshConfig` is not needed for the USDC reserve

The spike's open question was whether the xStocks market requires `scopeRefreshConfig`. `RefreshReserve` succeeded and logged a live price (`Token: USDC Price: 0.9999`) with `scopeRefreshConfig: undefined`, so the USDC borrow reserve needs no scope refresh. **Not yet answered for the xStock collateral reserves** — a borrow-only tx never refreshes them. Re-check when the first deposit-and-borrow runs.

## Bundle impact

| Measure | Value |
|---|---|
| `.next/static/chunks` total | ~10.2 MB (10,472 KB) |
| chunk count | 195 `.js` files |
| largest single chunk | 446 KB |

These are **absolute figures, not a delta.** Next 16 no longer prints per-route sizes, and there's no meaningful "before" baseline: the SDK imports and the only page that uses them (`/spike`) landed in the same wave as the first successful build, so there was never a build of this tree without them. The number to watch is whether this grows once real product UI ships; `/spike` is dev-only and 404s in production, so most of this weight should not reach production users.

Note that `serverExternalPackages` keeps klend-sdk out of the client bundle entirely, so the Kamino SDK contributes nothing to the figures above.

## Not verified in this wave

Called out so nobody assumes otherwise:

1. **Criterion 5** — no bytes have reached a real wallet prompt. Manual step on `/spike`.
2. **`lib/env/server.ts`'s client-import guard** — design.md 20.3 asks for a confirmation that importing it from a client module fails the build. Not re-tested here (it would mean deliberately breaking the build and reverting). The `server-only` package is still imported at the top of that file.
3. **Deposit-and-borrow** on Kamino — tx count and byte size unmeasured; needs a wallet holding an xStock.
4. **`SPIKE_WALLET_ADDRESS` is a public placeholder**, not a wallet holding xStocks or an existing obligation. It's adequate for bytes/bundling/account-resolution signal, which is what the spike is for, but every simulation result above is "empty wallet" shaped.
5. **A real signed broadcast** — never attempted. Deliberate.

## Consequences for later specs

- `lib/kamino/sdk.ts` is server-only. Build Kamino txs in a route handler, never in a client component. Consider adding `import "server-only"` to it to make this a build error rather than a convention.
- `serverExternalPackages` must keep listing `@kamino-finance/klend-sdk`. Removing it re-breaks the build.
- Jupiter has no such constraint — it can build client-side if a future flow needs it.
- Both protocols produce one tx for a simple borrow, so the Signing_Path's multi-tx loop is currently exercised only by the Kamino split path, which hasn't triggered yet.

## Launch simulation: measured sizes (`bun run sim:launch`)

Measured on mainnet public wallets with `sigVerify: false,
replaceRecentBlockhash: true` (nothing signed or sent). The Cantle fee
transfer is included in every borrow row (10 bps, fee destination a
stand-in token account of the mint). Every tx has the two compute-budget
ixs at index 0 and 1 and the owner as fee payer. Sizes vary a little per
wallet (new ATAs, farm refreshes).

| Scenario | Txs | Bytes per tx | CU used / limit |
|---|---|---|---|
| Kamino xStocks deposit | 1 | 574 | 129k / 1.0M |
| Kamino xStocks borrow + fee | 1 | 566–567 | 133–151k / 1.0M |
| Kamino xStocks repay | 1 | 473–492 | 135–174k / 1.0M |
| Kamino xStocks withdraw | 1 | 471–490 | 104–146k / 1.0M |
| Kamino xStocks deposit + borrow, first time | 1 | 797 | 298–300k / 1.0M |
| Kamino Main deposit | 1 | 565–786 | 127–486k / 1.0M |
| Kamino Main borrow + fee | 1 | 596–634 | 126–198k / 1.0M |
| Kamino Main repay | 1 | 502 | 108–120k / 1.0M |
| Kamino Main withdraw | 1 | 584–713 | 146–243k / 1.0M |
| Kamino Main deposit + borrow, first time | 1, or 2 (setup + lending) | 918, or 856 + 1003 | 287–293k / 1.0M |
| Kamino Main PYUSD borrow + fee | 1 | 647–709 | 180–320k / 1.0M |
| Kamino Main first time, Cantle referrer set | 1 | 922 | 270–285k / 1.0M |
| Kamino Main, obligation with 5–6 reserves (withdraw) | 1 | 732–752 | 272–305k / 1.0M |
| Jupiter vault deposit (new position) | 1 | 689 | 175k / 400k |
| Jupiter vault withdraw | 1 | 624 | 106k / 400k |
| Jupiter Earn USDC deposit | 1 | 768–778 | 56–70k / 250k |
| Jupiter Earn USDC withdraw | 1 | 801 | 56k / 250k |

The Main SOL borrow, the Jupiter vault borrow and repay, and the M1
foreign-referrer borrow were SKIPPED in some runs: the SOL reserve and the
xStock vaults had no borrowable liquidity at the time, and no sampled
wallet fit the foreign-referrer case. Their builders share the code paths
of the rows above.
