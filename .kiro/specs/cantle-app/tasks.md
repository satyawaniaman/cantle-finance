# Implementation plan: cantle-app

> **Partly superseded (2026-10-29).** The rules that no card touches a
> User_Owned_Path, `proxy.ts`, `app/layout.tsx`, or `next.config.ts` no
> longer apply (`.kiro/steering/single-app.md`), and the launch scope is now
> `.kiro/steering/product.md`. The cards' contracts remain reusable.

Five waves over three days. Cards inside a wave are file-disjoint and run in
parallel. The Planner checkpoints and commits once per wave.

- Paths relative to `seeker/` unless they start with `/` or `.kiro/`.
- Handoffs go to `.kiro/specs/cantle-app/handoffs/<task-id>.md`.
- **Only card 1.1 touches `package.json` / `bun.lock`.**
- No card touches a User_Owned_Path (`app/(marketing)/**`, `app/globals.css`,
  brand assets) or `proxy.ts`, `app/layout.tsx`, `next.config.ts`.
- Done_Gate per card: `bun run typecheck` + `bun run lint` pass, `bun run
  format` before handoff. `bun test` required for 2.4 and 3.2 (risk/decimal
  math). Planner checkpoints add `format:check` and `bun run build`.
- Every `(app)` screen inherits dark from `app/(app)/layout.tsx`. Build and
  review app screens in dark.

## Wave 1 — primitives and contracts (day 1 morning)

- [ ] 1.1 shadcn primitive batch
  - Add via the shadcn CLI: `table`, `card`, `input`, `label`, `select`,
    `tabs`, `badge`, `skeleton`, `dialog`, `dropdown-menu`, `tooltip`,
    `separator`, `sonner`, `slider`. Pin any new dependency exactly (no `^`).
  - Don't restyle them. They read the locked tokens already.
  - Owned: `components/ui/**`, `package.json`, `bun.lock`
  - _Blocks: 2.3, 3.1, 3.2, 4.1_

- [ ] 1.2 Shared contracts
  - `lib/protocols/types.ts` exactly as design.md "Contracts" specifies:
    `BorrowMarket`, `Position`, `BorrowArgs`, `LendingAdapter`, the two DTO
    interfaces, and the four `*ToDto` / `*FromDto` functions.
  - `lib/nav.ts`: `NavItem`, `NAV` (Borrow live, Portfolio live, Earn soon,
    Swap soon).
  - Pure types plus the DTO converters. No SDK import, no `server-only` — the
    client imports this.
  - Read first: design.md "Contracts", `lib/borrow/limit.ts` (note
    `PRICE_SCALE = 15`, LTV in **bigint basis points**), `lib/borrow/sort.ts`,
    `lib/solana/send-confirm.ts`
  - Owned: `lib/protocols/types.ts`, `lib/nav.ts`
  - _Blocks everything in waves 2–4. Land it first._

## Wave 2 — read layer (day 1)

- [ ] 2.1 Kamino read adapter
  - `lib/protocols/kamino-adapter.ts`: `listBorrowMarkets` from the reserve
    metrics API (`scripts/kamino-reserves-check.mts` already proves the
    endpoint and shape), `listPositions` from obligations, `buildBorrow`
    delegating to the existing `buildKaminoBorrow`.
  - `borrowApy` is already an APY — pass through, **don't** convert.
  - `server-only`: it reaches klend-sdk.
  - Owned: `lib/protocols/kamino-adapter.ts`

- [ ] 2.2 Jupiter read adapter
  - `lib/protocols/jupiter-adapter.ts`, same interface, from the vaults API
    (`scripts/jupiter-vaults-check.mts` proves it).
  - `borrowRate` is **nominal bps** → `Math.expm1(bps / 1e4)`. Use
    `oraclePriceOperate`, never `oraclePrice` or the liquidation price.
  - Owned: `lib/protocols/jupiter-adapter.ts`

- [ ] 2.3 App shell
  - `components/app-shell/{header,nav,wallet-button,soon-badge}.tsx`.
  - Header: wordmark, nav from `lib/nav.ts`, wallet connect on the right.
    Wallet button uses Privy (`useActiveSolanaWallet`, already built);
    connected state shows a truncated address and a disconnect item. `soon`
    nav items are non-interactive with a badge.
  - Update `app/(app)/layout.tsx` to render the header above `{children}`,
    keeping the existing `.dark` wrapper exactly as-is.
  - Owned: `components/app-shell/**`, `app/(app)/layout.tsx`
  - _Depends: 1.1, 1.2_

- [ ] 2.4 Health factor (+test)
  - `lib/borrow/health.ts` + `health.test.ts`. Integer math per design.md;
    `null` at zero debt; the three display bands.
  - Owned: `lib/borrow/health.ts`, `lib/borrow/health.test.ts`

## Wave 3 — markets and the table (day 1 end / day 2 start)

- [ ] 3.1 Registry, routes, hooks
  - `lib/protocols/registry.server.ts` (`server-only`), `app/api/markets/route.ts`,
    `app/api/positions/route.ts`, `lib/query/markets.ts` (hooks).
  - `Promise.allSettled` across adapters; log and omit a failed venue, return
    `degraded: Protocol[]`. Wrap both routes in `withServerMetrics`.
  - Query keys follow `[protocol, resource, ...params]` per tech.md.
  - Owned: `lib/protocols/registry.server.ts`, `app/api/markets/**`,
    `app/api/positions/**`, `lib/query/markets.ts`
  - _Depends: 2.1, 2.2_

- [ ] 3.2 Borrow table
  - `app/(app)/borrow/page.tsx`, `components/borrow/{market-table,market-row,filters}.tsx`.
  - Maps `BorrowMarket` → `BorrowTableRow`; sorts with the existing
    `sortBorrowRows`; reuses the `COL_*` constants in
    `components/borrow-table.ts`. Search by ticker or name, filter by protocol
    and by holdings. Figures use `font-mono tabular-nums`.
  - `protocols: []` tickers render greyed with the reason and no action.
  - Skeleton while loading; a per-venue notice when `degraded` is non-empty.
  - Owned: `app/(app)/borrow/page.tsx`, `components/borrow/**`
  - _Depends: 1.1, 3.1_

- [ ] 3.3 Wallet balances
  - `lib/solana/balances.ts` + `hooks/use-xstock-balances.ts`. Token-2022 aware
    (every xStock is Token-2022 — read `tokenProgram` per registry entry, a
    wrong guess reads as a zero balance). Read at `processed` commitment, for
    the reason in `lib/borrow/limit.ts`'s double-counting note.
  - Owned: `lib/solana/balances.ts`, `hooks/use-xstock-balances.ts`

## Wave 4 — the borrow flow (day 2)

- [ ] 4.1 Asset detail page
  - `app/(app)/borrow/[ticker]/page.tsx` + `components/borrow/venue-compare.tsx`.
  - Left: the venues for this ticker side by side (max LTV, borrow APY,
    liquidation threshold, available liquidity), plus your position if any.
  - Right: slot for the borrow panel from 4.2.
  - The user picks the venue explicitly. Never preselect "the better rate" and
    never auto-route — product rule, see `product.md`.
  - Owned: `app/(app)/borrow/[ticker]/**`, `components/borrow/venue-compare.tsx`

- [ ] 4.2 Borrow panel (+test)
  - `components/borrow/borrow-panel.tsx` + `lib/borrow/panel-math.ts` and its test.
  - Collateral amount + USDC amount, an LTV slider, 25/50/75/Max, a live
    health-factor preview from `lib/borrow/health.ts`, and the resulting
    liquidation price. Caps at `availableToBorrowAtomic`.
  - All amounts bigint. Floats only for display, via `lib/format.ts`.
  - Owned: `components/borrow/borrow-panel.tsx`, `lib/borrow/panel-math.ts`,
    `lib/borrow/panel-math.test.ts`

- [ ] 4.3 Build route and signing
  - `app/api/borrow/build/route.ts` (promoted from the spike route's pattern)
    and `hooks/use-borrow.ts` wiring the panel through `useSignAndSend`.
  - Emits the funnel: `tx_build_started` → `tx_built` → `tx_sign_requested` →
    `tx_signed` → `tx_confirmed`, or `tx_failed` with the stage. All carry
    `BorrowRevenueProps` — the catalog already has these events, so no
    `EventMap` change.
  - **Rent preflight:** a first position on either venue creates accounts. If
    SOL won't cover rent, say so before the wallet prompt, not after a failure.
  - Owned: `app/api/borrow/build/**`, `hooks/use-borrow.ts`
  - _Depends: 3.1, 4.2_

## Wave 5 — portfolio and ship (day 3)

- [ ] 5.1 Portfolio
  - `app/(app)/portfolio/page.tsx` + `components/portfolio/position-card.tsx`.
  - Per position: collateral, debt, health factor with its band, liquidation
    price, and repay/withdraw links out to the originating protocol.
  - Empty state points at `/borrow`.
  - Owned: `app/(app)/portfolio/**`, `components/portfolio/**`

- [ ] 5.2 Soon placeholders and root redirect
  - `app/(app)/earn/page.tsx`, `app/(app)/swap/page.tsx`, one shared
    `components/app-shell/soon-page.tsx`. Each says what's coming and links to
    `/borrow`.
  - `proxy.ts`'s `APP_PATHS` needs `/borrow`, `/portfolio`, `/earn`, `/swap`
    added and `APP_HOME` pointed at `/borrow` instead of `/waitlist`. **That
    file is Planner-owned** — this card writes the change into its handoff and
    the Planner applies it at the checkpoint.
  - Owned: `app/(app)/earn/**`, `app/(app)/swap/**`,
    `components/app-shell/soon-page.tsx`

- [ ] 5.3 States and mobile
  - Loading skeletons, empty states, error states, and a mobile pass over
    every screen from waves 3–5. Table collapses to cards under `sm` (600px).
  - Owned: narrow edits across wave 3–5 files — runs alone, no parallel card.

- [ ] 5.4 Final checkpoint (Planner)
  - Full gate plus `bun run build`. Apply 5.2's `proxy.ts` change. Walk the
    whole flow on the app host with a real wallet: connect → compare → borrow
    → see the position. Then Vercel preview.

## Dependency graph

```json
{
  "waves": [
    { "id": 1, "tasks": ["1.1", "1.2"] },
    { "id": 2, "tasks": ["2.1", "2.2", "2.3", "2.4"] },
    { "id": 3, "tasks": ["3.1", "3.2", "3.3"] },
    { "id": 4, "tasks": ["4.1", "4.2", "4.3"] },
    { "id": 5, "tasks": ["5.1", "5.2"] },
    { "id": 6, "tasks": ["5.3", "5.4"] }
  ]
}
```

```mermaid
flowchart LR
  T12["1.2 contracts"] --> T21["2.1 kamino"]
  T12 --> T22["2.2 jupiter"]
  T11["1.1 primitives"] --> T23["2.3 shell"]
  T12 --> T23
  T21 --> T31["3.1 routes"]
  T22 --> T31
  T31 --> T32["3.2 table"]
  T11 --> T32
  T32 --> T41["4.1 detail"]
  T24["2.4 health"] --> T42["4.2 panel"]
  T42 --> T43["4.3 signing"]
  T31 --> T43
  T43 --> T51["5.1 portfolio"]
```

## Risk notes

- **1.2 is the critical path.** Four cards consume those types. If it slips,
  wave 2 stalls.
- **klend-sdk is server-only.** Any adapter or registry touching Kamino must
  be `server-only`, and no client component may import it. Breaking this
  fails `bun run build`, not runtime.
- **bigint over the wire.** `JSON.stringify` throws on bigint. Use the DTO
  converters; don't add a global serializer to paper over a miss.
- **Rate basis.** Jupiter nominal bps needs `Math.expm1`; Kamino's `borrowApy`
  does not. Comparing them unconverted is the one bug that makes the whole
  product wrong while looking right.
- **Operate vs liquidation price.** Sizing on the liquidation price quotes
  limits the chain won't honour. They're often equal, which is what makes it
  easy to miss.
