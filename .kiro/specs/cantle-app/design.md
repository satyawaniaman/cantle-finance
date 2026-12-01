# Design: cantle-app (the product)

> **Partly superseded (2026-10-29).** The host (`app.cantlefinance.xyz`),
> the user-owned-path limits, and the scope exclusions (repay/withdraw
> linking out, no Earn, no Swap) are replaced by
> `.kiro/steering/single-app.md` and `.kiro/steering/product.md`: one app
> on `cantlefinance.xyz` with the full lifecycle, Earn, and Swap. The
> contracts (`LendingAdapter`, `BorrowMarket`, `Position`, `/api/markets`,
> `/api/positions`, `/api/borrow/build`) remain the starting point.

The app host, `app.cantlefinance.xyz`. Dark surface. Borrow ships first;
Earn and Swap are scaffolded in the nav from day 1 so the shell is honest
about what exists.

Foundation already built and verified: both protocol builders (simulated on
mainnet), the Signing_Path, registries, borrow math, env, analytics, metered
RPC. This spec is the product on top of it. Nothing here re-derives math that
`lib/borrow/*` already does.

## Two axes of extension

Everything below exists to make these two cheap:

1. **Venues.** Adding a lending protocol = one adapter file + one registry
   entry. No UI change, no new component. No component may name a protocol.
2. **Features.** Adding Earn or Swap = one route folder + one nav entry.

A third axis is already free: the asset universe is registry-driven, so
widening coverage is adding rows to `lib/jupiter/xstocks.ts`.

## Capability model: borrow is narrow, buy is wide

Borrowable assets are bounded by what a venue lists as collateral — 10 on
Kamino, 4 on Jupiter. Swappable assets are the whole Backed xStock universe,
because a swap needs no lending market.

This needs no second registry. `XStock.protocols: readonly Protocol[]` already
expresses it:

- `protocols: ["kamino", "jupiter"]` → borrowable on both
- `protocols: ["kamino"]` → Kamino only (gets the "Kamino only" tag via
  `isKaminoOnly`)
- `protocols: []` → **swap-only.** Not borrowable anywhere.

The borrow table shows `protocols: []` rows greyed with the reason ("no venue
lists this as collateral"), so the aggregator reads complete without implying
you can borrow against them.

## Contracts

### `lib/protocols/types.ts` — pure types, importable anywhere

These carry **exact integers in the units `lib/borrow/limit.ts` already
expects**, so an adapter converts once, at the edge, and the UI never
converts at all. Do not change these to floats: `limit.ts` exists because a
borrow limit quoted from a float that rounded up is a transaction that fails
simulation.

```ts
import type { LaunchTicker, Protocol } from "@/lib/jupiter/xstocks"
import type { BuiltTransaction } from "@/lib/solana/send-confirm"

/** One borrowable pair on one venue, normalized across protocols. */
export interface BorrowMarket {
  protocol: Protocol
  ticker: LaunchTicker
  /** "Kamino" | "Jupiter Lend". Display + the sort tiebreak. */
  venueLabel: string
  collateralMint: string
  collateralDecimals: number
  /** Max borrow LTV in basis points. Feeds CollateralInput.ltvBps directly. */
  maxLtvBps: bigint
  /** Liquidation threshold in basis points. */
  liquidationThresholdBps: bigint
  /**
   * Collateral oracle price scaled by 10^PRICE_SCALE (15), from
   * `lib/borrow/limit.ts`. MUST be the operate price, never the liquidation
   * price (solana-tx-rules.md). Feeds CollateralInput.priceScaled.
   */
  collateralPriceScaled: bigint
  /**
   * Borrow APY as a decimal (0.0589 = 5.89%), already on one basis:
   * Jupiter nominal bps through Math.expm1(bps/1e4), Kamino borrowApy as-is.
   * Normalizing is the ADAPTER's job — by the time a value is a BorrowMarket
   * it is comparable, and the UI never converts a rate.
   */
  borrowApy: number
  /** USDC still drawable from this venue, atomic (6dp). */
  availableLiquidityAtomic: bigint
  /** Outstanding borrows, USDC atomic. The table's "Size" column. */
  totalBorrowedAtomic: bigint
  /** The venue's minimum borrow, atomic, where it publishes one. */
  minimumBorrowAtomic?: bigint
  /** Opaque per-venue handle the builder needs: Kamino reserve / Jupiter vaultId. */
  ref: string
}

export interface Position {
  protocol: Protocol
  ticker: LaunchTicker
  venueLabel: string
  collateralAtomic: bigint
  collateralDecimals: number
  debtUsdcAtomic: bigint
  liquidationThresholdBps: bigint
  collateralPriceScaled: bigint
  /** null when there is no debt — not 0, not Infinity. */
  healthFactor: number | null
  ref: string
}

export interface BorrowArgs {
  owner: string
  market: BorrowMarket
  /** 0n = borrow only, against collateral already posted. */
  collateralAtomic: bigint
  borrowUsdcAtomic: bigint
  priorityMicroLamports: bigint
}

export interface LendingAdapter {
  readonly id: Protocol
  readonly label: string
  listBorrowMarkets(): Promise<BorrowMarket[]>
  listPositions(owner: string): Promise<Position[]>
  buildBorrow(args: BorrowArgs): Promise<BuiltTransaction[]>
}
```

### Wire DTOs — bigint does not survive JSON

Every route crossing the server/client boundary serializes atomic amounts as
**decimal strings**. This is the single most likely source of a silent bug in
this spec, so the DTOs are explicit rather than a generic mapped type:

```ts
export interface BorrowMarketDto
  extends Omit<BorrowMarket,
    "maxLtvBps" | "liquidationThresholdBps" | "collateralPriceScaled" |
    "availableLiquidityAtomic" | "totalBorrowedAtomic" | "minimumBorrowAtomic"> {
  maxLtvBps: string
  liquidationThresholdBps: string
  collateralPriceScaled: string
  availableLiquidityAtomic: string
  totalBorrowedAtomic: string
  minimumBorrowAtomic?: string
}

export function marketToDto(m: BorrowMarket): BorrowMarketDto
export function marketFromDto(d: BorrowMarketDto): BorrowMarket
// Same pair for Position / PositionDto.
```

`JSON.stringify` on a bigint throws, so a missing conversion fails loudly at
the route rather than silently producing `"[object Object]"`. Keep it that way;
don't add a global BigInt serializer.

### `lib/protocols/registry.server.ts` — server-only

```ts
import "server-only"
export const ADAPTERS: Record<Protocol, LendingAdapter>
export function listAdapters(): LendingAdapter[]
```

**Why server-only:** `@kamino-finance/klend-sdk` does a bare `require('fs')`
and is listed in `serverExternalPackages`. It cannot be imported from a client
component at all (see `docs/integrations/compat-spike.md`). So the registry —
which imports both adapters — is server-only, and the client reaches venue data
exclusively through the API routes below. This constraint is why the read layer
is server-side rather than a client fetch.

### Routes

| Route | Returns |
|---|---|
| `GET /api/markets` | `{ markets: BorrowMarketDto[] }` — every venue, settled in parallel |
| `GET /api/positions?owner=<base58>` | `{ positions: PositionDto[] }` |
| `POST /api/borrow/build` | `{ txs: BuiltTransaction[] }`, or `502 { error, protocol }` |

All three wrap in `withServerMetrics`. `/api/markets` uses
`Promise.allSettled` across adapters: one venue being down degrades to a
partial table, never an empty one. A rejected adapter is logged and omitted,
and the response carries `{ degraded: Protocol[] }` so the UI can say which
venue is missing instead of silently under-reporting.

### `lib/nav.ts`

```ts
export interface NavItem {
  href: string
  label: string
  status: "live" | "soon"
}
export const NAV: readonly NavItem[]
```

Day-1 value: Borrow `live`, Portfolio `live`, Earn `soon`, Swap `soon`. The
header renders from this; `soon` items render non-interactive with a badge.
Adding a feature is one entry.

## Health factor

One implementation, `lib/borrow/health.ts`, shared by the borrow preview and
the portfolio. Integer math on the same scaled inputs as `limit.ts`:

```
healthFactor = (collateral · price · liquidationThreshold) / debt
```

`null` when debt is 0 (no position to be unhealthy). Display bands: `>= 1.5`
safe, `1.2–1.5` caution, `< 1.2` at risk. Per `design.md`, risk is never
communicated by colour alone — always a number plus a word.

## UI surfaces

- **`/borrow`** — the market table. Search, protocol filter, asset filter,
  sortable via the existing `lib/borrow/sort.ts` and the column constants in
  `components/borrow-table.ts`. Rows map `BorrowMarket` → `BorrowTableRow`
  (which already `extends BorrowSortRow`). Non-borrowable tickers greyed.
- **`/borrow/[ticker]`** — detail. Left: venue comparison for that ticker,
  stats, your position. Right: the borrow panel.
- **`/portfolio`** — positions across venues, health factor each, repay and
  withdraw linking out to the originating protocol (Cantle doesn't build those
  in this spec).
- **`/earn`, `/swap`** — the `soon` placeholder, one shared component.

The borrow panel sizes with `availableToBorrowAtomic` from
`lib/borrow/limit.ts`. It must pass the **operate** price and must not pass
the wallet balance and the posted collateral as two pools unless the wallet
read is at `processed` commitment — the double-counting note in that file
explains why.

## What this spec does not do

No repay or withdraw transactions (links out). No cross-protocol move or
refinance — permanent product rule, not a deferral. No Earn or Swap
implementation. No third venue; the adapter shape is the preparation for one.
