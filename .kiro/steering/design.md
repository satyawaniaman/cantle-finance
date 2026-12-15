---
inclusion: fileMatch
fileMatchPattern: "{components,app}/**/*.{tsx,css}"
---

# Design system

**Reference: Save (save.finance), dark.** Screenshots are in `reference/`
(local only, never committed). Transaction UX follows Project 0
(`app.0.xyz/DESIGN.md`): an action box with a simulated preview. Cantle has
**one dark surface** for every route, product and content alike. There is no
light theme, no theme toggle, and no `.dark` wrapper split.

Tokens live in one set in `app/globals.css`. The four earlier themes
(app.0.xyz violet, cream/ink/orange, spruceid, the forced-light marketing
surface) are retired. Use semantic utilities only. Literal hex is allowed
in exactly two places: an OG image file, and
`lib/compliance/restricted-page.ts` (the static 451 page the proxy returns
before routing, which renders outside the app CSS).

## Palette (target values)

| Token | Value | Use |
|---|---|---|
| `background` | `#0E0E24` | deep navy/indigo page |
| `card` | `#14163A` | panels, tables, action box: one step lighter |
| `popover` | `#1A1D45` | menus, tooltips, dialogs |
| `muted` / `secondary` | `#1A1D45` | table group rows, quiet buttons, chips |
| `border` | `#262A5A` | 1px hairlines |
| `foreground` | `#F2F3FA` | primary text |
| `muted-foreground` | `#8F96C2` | blue-grey secondary text, USD second lines |
| `primary` / `brand` | `#FF5522` | Cantle orange: primary actions, active tab, mark |
| `primary-foreground` | `#0E0E24` | text on orange |
| `destructive` | a red that reads on navy | errors, liquidation risk (with words) |
| `ring` | orange, visible on navy | keyboard focus |

The theme step may adjust values for contrast; keep the roles. Body text and
secondary text must meet WCAG AA (4.5:1) on `background` and `card`.
A soft gradient light-streak in the top-right of the page is allowed as a
static decorative background. Motion is limited to the list in "Motion"
below.

## Motion

Motion is near-invisible (reference: hylo.so). Tokens live in
`app/globals.css` (`@theme static`): `--ease-out`
`cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out`
`cubic-bezier(0.77, 0, 0.175, 1)`, `--duration-fast` 150ms,
`--duration-base` 200ms, `--duration-slow` 250ms. The `ease-out` utility is
the token curve.

Allowed, and nothing else:

- **Skeleton shimmer**: `Skeleton` (`cantle-skeleton` utility), a 1.6s
  linear sweep with at most 6% foreground mixed into `muted`.
- **First-load fade**: `cantle-enter`, 200ms opacity plus a 4px rise, played
  once when data replaces its skeleton (`hooks/use-first-load-enter.ts`).
- **Overlays**: menus, selects, popovers and tooltips enter in 150ms and
  exit in 100ms, scaling from their trigger (`origin-(--transform-origin)`,
  `zoom-in-95`); dialogs enter in 200ms and exit in 150ms from the center.
- **Tab indicator**: the underline tabs' indicator slides in 200ms.
- Existing micro-feedback: button press scale, chevron rotation, the refresh
  spin, the cookie card's 250ms entrance.

Rules: every motion uses `--ease-out` (never `ease-in` for an entrance),
stays at or under 250ms, animates only `opacity` and `transform` (the tab
indicator's width is the one exception), and is static under
`prefers-reduced-motion` (the first-load fade keeps a 150ms opacity fade, no
transform). Never animate a value on refetch (data refreshes every 15–60s),
never animate a keyboard-driven action, and never add page-transition
slides.

## Layout (Save content, Hylo structure)

- **Column**: one centered `max-w-6xl` column (`px-4 sm:px-6`) for the nav,
  every page and the footer. Prose and the docs article cap their own line
  length inside it.
- **Top nav**: Cantle mark, then Dashboard, Swap, $CANTLE, and a
  **Resources** dropdown holding Security, Docs, Blog, Whitepaper, About and
  the X / Telegram links. The active link is brighter text
  (`text-foreground font-medium`) with no pill. Right side: refresh,
  network/RPC status, and the wallet button (mono "Connect wallet", then a
  truncated mono address with a dropdown). On phones (under `lg`) the primary
  routes move to a fixed bottom tab bar - Dashboard, Stocks, Swap, $CANTLE
  and More - where More opens the sheet listing every route and the network
  status; the shell reserves the bar's height above the footer.
- **Page structure**: one idea per surface. A `PageHeader`
  (`components/shell/page-header.tsx`: title, optional one-line subtitle,
  optional meta line, right-aligned actions), then one main card, then
  secondary sections under underline tabs (`TabsList variant="line"`). The
  Dashboard keeps its pool tabs as its header.
- **$CANTLE before launch**: PageHeader, a three-cell hero row (launch
  date, supply, team), one launch card, the disclosure.
- **Stats**: `Stat` (`components/shell/stat.tsx`): an 11px uppercase muted
  label, a tabular mono value, an optional delta chip (a sign or word, never
  colour alone) and a sub-line. `size="sm"` for KPI cells that form a
  card's header row with hairline dividers; `size="hero"` for the
  big-number row at the top of $CANTLE.
- **Loading**: shape-matched. A loading branch renders the loaded layout
  with real labels and headers; only values become `Skeleton` blocks of the
  value's size (`StatSkeleton` for stats, row skeletons with the same cells
  and height for tables). Never skeleton static text.
- **Empty states**: `EmptyState` (`components/shell/empty-state.tsx`): a
  centered icon, a one-line title, a one-line muted hint, optional action.
- **Segmented controls**: `Segmented` (`components/ui/segmented.tsx`), small
  `h-7` pills in a `muted` track, active on `accent`, right-aligned in a
  card header.
- **Proportion bars**: `ProportionBar` (`components/shell/proportion-bar.tsx`),
  a 6px stacked bar with a named legend, `chart-1`, `chart-2`, `success`,
  `muted-foreground` only.
- **Main column** plus a **right-rail account panel** on wide screens
  (`minmax(0,1fr) 320px`, sticky from lg): the account overview, then
  "Positions | Wallet" underline tabs. On narrow screens the rail stacks
  below the table, with a compact account summary strip (net value, lowest
  health factor) above the table that jumps to it.
- **Status footer**: "Cantle <year>", TVL, TPS, and X/Telegram links.
- **Dashboard**: underline pool tabs with the asset search, the KPI cells
  (total deposits, total borrows, TVL) as the card's header row, then the
  table with collapsible group rows.
- **Action box** (P0): tabs for deposit, withdraw, borrow, repay; an amount
  input with balance and max; a preview with each fee on its own line,
  health factor before → after, and liquidation price; one primary button.

## Stock surfaces

Tokenized-stock screens use the same dark Cantle system, never a separate
palette.

- **`/stocks`**: search with ⌘K; labelled chain and issuer filters with
  counts; a table of real assets (name/ticker, variant cluster, 7d spark,
  24h, fair value); an empty state with reset; `—` for missing data. The page
  is full when disconnected; connecting adds "You hold" badges on held
  assets.
- **`/stocks/[ticker]`**: a "Fair value of one real share" header with market
  session and time, chart, sticky trade card, and an "Every token" table with
  issuer, chain, price per real share, premium/discount vs fair value, depth,
  explorer and copy. Non-Solana rows are marked "Solana only for now". A
  "Not quoted right now" expander gives plain-word reasons; ISIN and external
  links sit with the asset facts. Disconnected, the form stays editable and
  the CTA is "Connect wallet to buy NVDA" (with the asset ticker); connected,
  it shows balances, ranked routes, and a CTA naming the exact variant.
- **`/issuers` and `/issuers/[id]`**: issuer cards with description, assets,
  tokens and chains. The detail page adds header links, stats, "What you
  hold" facts with source and checked date, an asset table sorted by depth,
  a "Priced now" filter, and information-only eligibility/redemption notes.
  Both work disconnected.
- **`/swap`**: the variant-aware picker groups asset search results into
  variant rows showing issuer, chain, truncated mint and verification check.
  "Your tokens" comes first when connected, "Popular" otherwise. When the
  output is a stock, the routes panel shows a Connect empty state
  disconnected; connected it ranks variants by real shares with a "Most
  shares" label, fee, impact, ETA and refresh countdown. Auto-select may
  choose the best route, but always shows its exact issuer and mint; the user
  can pin another variant, and the CTA names the selected variant.
- **Account panel**: stock holdings are grouped by real asset and show real
  shares, the token amount per variant, and USD value. Loading uses skeleton
  rows; the empty state is "No stocks yet" with a Buy link.

Loading and connection rules for every stock surface:

- Shape-matched skeletons for every async block. Forms stay live while
  quotes load; quote rows skeleton, never spinners.
- No fake zeros before connect; personal data appears only after connect.
  Market data and educational content remain available disconnected.
- Freshness sits with every number block: quote age and next refresh, price
  time, official-list checked date, and portfolio updated time.
- Real values render statically. Any number motion is an enhancement that
  respects `prefers-reduced-motion` and never hides a value if rAF is paused.

## Tables

- Quiet rows: no zebra striping, `border-border/60` hairlines, 56px
  (`h-14`) market and pool rows, muted `text-xs` headers. Numbers
  right-aligned; the USD value sits under the token amount as a muted
  second line.
- Every column header sorts. A dotted underline marks a header or value with
  a tooltip.
- Dimmed figures mean a cap was hit; say so in the tooltip.

## Typography

- Clean sans for UI and labels (`font-sans`), mono for addresses and figures
  (`font-mono`). Fonts load via `next/font` in `app/layout.tsx`.
- Every amount, APY, LTV, price, or health factor uses `tabular-nums` so
  columns align.
- No serif display face.

## Shape and spacing

- One `--radius` for the app (about 8–10px), with the proportional scale.
  Never hardcode `rounded-[Npx]`.
- Cards have a 1px `border` hairline and no heavy shadows.
- `sm` breakpoint is 640px.

## Components

- Import primitives from `@/components/ui/*`. Feature components go in
  `components/<feature>/`.
- shadcn style is `base-nova` on Base UI, icons `@tabler/icons-react`
  (`components.json`). Add primitives with the shadcn CLI rather than
  hand-writing them.
- `cn()` (`lib/utils.ts`) merges classes; `cva` handles variants. Both are
  registered as `tailwindFunctions` in `.prettierrc`, so Prettier sorts their
  class strings.

## Brand

- Keep the existing Cantle mark assets in `public/brand/`. File names are
  kebab-case with no spaces; update every reference when renaming.

## Accessibility (non-negotiable)

- Every input gets a visible `<label>`. Errors set `aria-invalid` and are
  announced in an `aria-live` region.
- Keyboard focus must be visible (the `--ring` token).
- Buttons disable while pending and carry `aria-busy`.
- Never signal risk with colour alone. A health factor shows a number and a
  word, not just red.
- Reduced motion renders content without motion.
