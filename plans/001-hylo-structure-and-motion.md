# Plan 001: Hylo-style structure and subtle motion

- Base commit: `3ae8551` (branch `foundation`). Stamp the commit you start from in your handoff.
- Scope: **layout, presentation, and motion only.** Colors do not change. Use only the existing tokens in `seeker/app/globals.css` (`background`, `card`, `popover`, `muted`, `accent`, `border`, `foreground`, `muted-foreground`, `primary`, `success`, `warning`, `destructive`, `chart-1`, `chart-2`). Add no new color value anywhere.
- Out of scope: no data, API, transaction, fee, compliance or business-logic change. No new dependency (`tw-animate-css` is already imported, and there is no motion library). Never edit `lib/**` except pure display helpers if a step requires it.
- Reference: 12 hylo.so screenshots supplied by the user (Earn, Stake, loading state, Portfolio, Resources menu, Journey/leaderboard, Transparency Collateral/Yield, Protocol Stats Overview/Volume/Revenue, Ecosystem).

## What Hylo does (the bar)

1. **Narrow centered column.** Content sits in a centered container about 1120–1200px wide, with empty margins on wide screens. Cantle uses `max-w-screen-2xl` (1536px), so it reads wide and dense.
2. **Shape-matched loading.** Before data arrives, Hylo renders the *exact* final layout. Real labels stay visible ("hyloSOL APY", "Total Staked"). Each value, chart bar, input and button is a static muted block at its final size, and the content replaces it in place with no layout shift. Cantle shows generic full-width bars (`h-9 w-full`) that don't match the final rows, then the rows pop in.
3. **One idea per surface.** Each page has a title (optionally a one-line subtitle or a "Data as of" meta), one primary card, then secondary sections under underline tabs ("Your Position | Transactions"). The right rail holds only the action card.
4. **KPI cells as the card header.** A row of 2–4 metric cells forms the top of the main card: a small label, a large tabular value, and an optional delta chip. On Earn and Stake, the first cell is "selected", marked by a 2px primary underline.
5. **Big-number hero.** A small uppercase label (11px, tracking-wide, muted), then a large number (32–40px, tabular), then a small delta chip and a muted sub-line.
6. **Quiet tables.** No zebra striping, hairline row borders, generous row height (about 48–56px), muted right-aligned column headers, a chevron or kebab at the row end, and grouped rows with a small chip.
7. **Compact segmented controls.** Range toggles (7D 30D 90D All, PnL / Net value) are small pills in a `muted` track, right-aligned in the card header.
8. **Empty states.** Inside a card: a centered icon, a one-line title and a one-line muted hint. No walls of text.
9. **Short nav.** Four or five primary text links. The active link is brighter text with no pill background. A "Resources" dropdown holds secondary destinations and social icons.
10. **Proportion bars.** A thin stacked bar with a legend shows a split (TVL by product, backing by class).
11. **Motion is almost invisible.** Skeletons are calm, content fades in on arrival, menus scale from their trigger, and tab underlines slide. Nothing moves on number refreshes.

## Motion audit of Cantle (vetted)

| # | Sev | Category | Location | Finding | Fix |
|---|---|---|---|---|---|
| M1 | HIGH | Missed / cohesion | `components/dashboard/market-table.tsx` ~L151–159, `components/pools/pools-table.tsx` ~L151–155, `components/rewards/leaderboard.tsx` ~L80, `components/account/account-panel.tsx` ~L116, `components/cantle/cantle-view.tsx` L39 | Loading skeletons are generic full-width bars, so the layout jumps when data lands. | Shape-matched skeletons per component (step 4) |
| M2 | HIGH | Easing | `components/ui/skeleton.tsx` L7 | `animate-pulse` is Tailwind's 2s full-opacity pulse (`cubic-bezier(0.4,0,0.6,1)`, opacity 1→0.5). That reads as blinking on navy and is not reduced-motion aware. | A calm shimmer, `motion-reduce` static (step 2) |
| M3 | HIGH | Missed | Every data component | Content swaps in with no transition on data arrival. | `.cantle-enter` fade, 200ms (step 2) |
| M4 | MED | Tokens | `app/globals.css` | No easing or duration tokens; every component uses tw-animate defaults (`ease`) or inline `ease-[ease-out]`. | Add tokens (step 1) |
| M5 | MED | Easing | `components/ui/{select,dropdown-menu,popover,tooltip,dialog}.tsx` | Enter and exit use the default `ease` at 100ms. | `ease-(--ease-out)`, 150ms in and 100ms out (step 6). Keep `zoom-in-95` and the existing origin classes. Do not use `scale(0)`. |
| M6 | LOW | Missed | Tabs (pool tabs, underline tabs) | The active indicator jumps. | Base UI `Tabs.Indicator`, sliding 200ms (step 6) |
| M7 | LOW | A11y | `components/marketing/cookie-consent.tsx` L82 | 300ms default ease slide; fine but off-token. | Token ease, 250ms |

Already correct, leave alone: the refresh-button spin (`motion-reduce:animate-none`), the chevron rotations in `group-row.tsx`, `wallet-balances.tsx` and `position-list.tsx`, and the button `transition-[...] duration-150 ease-[ease-out]`. The button `ease-out` may move to the token, but nothing else changes there.

**Explicit don'ts:** never animate numbers or values on refetch (financial data refreshes every 15–20s), never animate on keyboard-driven actions, never add page-transition slides, never animate `width`/`height`/`top`/`left` (only `opacity` and `transform`), never exceed 250ms for UI, and never use `ease-in` for an entrance.

## Steps (execute in order)

### 1. Motion tokens: `seeker/app/globals.css`
Add to `@theme inline`. These are new tokens, not colors:
```css
--ease-out: cubic-bezier(0.23, 1, 0.32, 1);
--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
--duration-fast: 150ms;
--duration-base: 200ms;
--duration-slow: 250ms;
```
Tailwind 4 then exposes `ease-out` as the strong curve. Check that the existing `ease-[ease-out]` arbitrary values still compile. Optionally switch them to `ease-out`.

### 2. Skeleton and enter utilities: `globals.css` + `components/ui/skeleton.tsx`
- Add `@keyframes cantle-shimmer`: a `background-position` sweep of a linear gradient built from existing tokens, `var(--muted)` → `color-mix(in oklab, var(--muted), var(--foreground) 6%)` → `var(--muted)`. Run it over 1.6s `linear infinite`, at `background-size: 200% 100%`. It must stay subtle: the highlight is at most 6% foreground mixed into `muted`.
- `@utility cantle-skeleton`: `background: var(--muted)` plus the shimmer. Under `@media (prefers-reduced-motion: reduce)`, use no animation and a static `var(--muted)`.
- `@keyframes cantle-enter`: `from { opacity: 0; transform: translateY(4px) }` to `opacity: 1; transform: none`.
- `@utility cantle-enter`: `animation: cantle-enter var(--duration-base) var(--ease-out) both`. Reduced motion: opacity only, 150ms, no transform.
- `skeleton.tsx`: replace `animate-pulse rounded-md bg-muted` with `cantle-skeleton rounded-md`. Keep `aria-hidden` on decorative blocks. Busy containers keep `aria-busy="true"`.

### 3. Layout container and page structure
- `app/(app)/layout.tsx`: change `max-w-screen-2xl` to `max-w-6xl` (1152px), keep `px-4 sm:px-6`, and use `py-8`. The Dashboard and right rail grid must still fit at 1280px. Use a rail of about `minmax(0,1fr) 340px`, and stack below `lg`.
- Make the content routes (`app/(marketing)/**` layout: docs, blog, legal, whitepaper, about) use the same centered width. Docs may stay wider if its TOC needs it.
- Add `components/shell/page-header.tsx`: `{ title, subtitle?, meta?, actions? }`. The title is `text-2xl font-semibold`, the subtitle is muted `text-sm`, and `meta` is a small muted line with an optional green `success` dot ("Data as of 01:47"). `actions` is right-aligned (segmented control). Use it on Pools, Rewards, Swap, $CANTLE and Security. The Dashboard keeps its tab header.
- Add `components/ui/segmented.tsx` (or use Base UI `ToggleGroup` via the shadcn CLI if it is already present): small pills in a `bg-muted` track, the active pill `bg-accent text-foreground`, `h-7 text-xs`.
- Add `components/shell/stat.tsx`: `{ label, value, sub?, delta?, size: "sm" | "hero" }`. The label is `text-[11px] uppercase tracking-wider text-muted-foreground`, the value is `tabular-nums font-mono` (`text-lg` for sm, `text-4xl` for hero), and delta is a chip (`success` or `destructive` text on `muted` with a word or sign, never color alone). Export a `StatSkeleton` that keeps the real label and replaces only the value with a skeleton block of the value's height.
- Add `components/shell/empty-state.tsx`: `{ icon, title, hint, action? }`, centered in a card with `py-12`. Use it for: account panel disconnected ("No wallet connected · Connect your wallet to view your positions"), no positions, empty leaderboard, empty buybacks or revenue, rewards disabled, and no search results.

### 4. Shape-matched skeletons (the "subtle loading before rendering")
For each component below, the loading branch renders the same DOM structure as the loaded branch: same rows, cells, paddings and heights. Real static labels and headers stay visible, and each dynamic value is a `Skeleton` sized to the value (for example, an asset cell gets a 32px circle, a 64×12 symbol bar and a 40×10 price bar; numeric cells get right-aligned 56×12 and 40×10 bars). When data arrives, wrap the loaded body in `cantle-enter`. The enter must play **only on the first successful load**, not on every refetch. Gate it on a `useRef` "has shown data" flag, or key it to `isPending → success`, never to `dataUpdatedAt`.
- Dashboard `market-table.tsx`: 6 skeleton rows matching `MarketRow` cell layout. Group header rows stay as real text if known.
- Dashboard summary strip: render each label with a value `StatSkeleton`.
- Pool tabs: render the real tab labels; never skeleton static text.
- `pools-table.tsx`: rows matching `PoolRow` (asset icon stack, name, TVL, equity).
- `account-panel.tsx`: disconnected shows `EmptyState`. Pending shows a skeleton of the overview card (health, deposited, borrowed) and 2 position rows.
- Action box (`components/action/*`): while a market or preview loads, keep the input and labels real and skeleton only the preview line values. The primary button stays real, disabled, `aria-busy`.
- `swap` card: quote out-amount and fee lines skeleton while quoting. The input stays live.
- `rewards/*`: stat cards with real labels, leaderboard rows matching row layout (rank, address, points).
- `cantle-view.tsx`: replace the `h-32` block with the real card layout using `StatSkeleton`s.
- `security/*`: static content needs no skeleton; only env-driven address rows if they load.

### 5. Presentation changes (structure only)
- **Nav** (`components/shell/site-nav.tsx` and mobile nav): primary links Dashboard, Pools, Rewards, Swap, $CANTLE. Add a **Resources** dropdown (existing `dropdown-menu` primitive) containing Security, Docs, Blog, Whitepaper, About, and a row of X / Telegram icon links. The active link is `text-foreground font-medium` with no background. Inactive links are `text-muted-foreground hover:text-foreground`. Keep keyboard focus rings. Keep every route reachable, and keep the mobile nav listing all routes.
- **Dashboard**: make the summary strip the top row of the main card (KPI cells with `Stat size="sm"`, hairline dividers between cells), and remove its separate boxed look. The pool tabs become underline tabs (2px `primary` bottom border on the active tab, bold text). The table rows get `h-14`, a hairline `border-border/60`, muted right-aligned headers and no zebra. Keep sort, tooltips, groups, "Kamino only" tags and "Buy" links.
- **Right rail**: `lg:sticky lg:top-20`, holding only the account panel. Under it, use underline tabs "Positions | Wallet" instead of stacked collapsibles if that reduces clutter. Keep every piece of data that is currently shown.
- **Pools, Rewards, $CANTLE, Security**: `PageHeader` at the top, then one main card, then secondary sections under underline tabs where there are several (for example $CANTLE: "Revenue | Buybacks | Staking"; Rewards: "Leaderboard | Referrals"). $CANTLE and Rewards use a `Stat size="hero"` row at the top, Hylo Transparency style: centered or left, 3 stats.
- **Proportion bar** (`components/shell/proportion-bar.tsx`): a thin 6px stacked bar with a legend, using `chart-1`, `chart-2`, `primary`, `success` and `muted-foreground` only. Use it on Pools for TVL by venue. Skip it if the data isn't already available client-side.
- Remove decorative clutter: duplicate helper paragraphs and redundant borders inside cards (cards keep one outer hairline).

### 6. Overlay and tab motion
- `components/ui/{select,dropdown-menu,popover,tooltip}.tsx`: in each content className, set `data-open:duration-150 data-closed:duration-100 ease-(--ease-out)` and keep `fade` plus `zoom-in-95`/`zoom-out-95`. Confirm the content has `origin-(--transform-origin)` (Base UI sets the variable), so it scales from the trigger. Tooltips: `data-instant` / delay-group behavior unchanged.
- `components/ui/dialog.tsx`: the overlay fades 150ms. The content uses `zoom-in-95 fade-in` at 200ms `ease-(--ease-out)` and exits at 150ms. The origin stays center, which is correct for modals.
- Tabs: if `components/ui/tabs.tsx` exists (Base UI), render `Tabs.Indicator` as the underline with `transition-[translate,width] duration-200 ease-(--ease-out)` using Base UI's `--active-tab-left` / `--active-tab-width` CSS vars, plus `motion-reduce:transition-none`. Otherwise do a static underline and skip the slide.
- `cookie-consent.tsx`: `duration-250 ease-(--ease-out)`.

### 7. Steering
In `.kiro/steering/design.md`, replace "nothing else animates by default" with a short **Motion** section. Allowed motion is: skeleton shimmer, a 200ms fade-and-rise on first data load, overlay enter/exit 100–200ms, and the tab indicator slide. Every one uses `--ease-out`, stays at or under 250ms, and is static under reduced motion. Never animate values on refetch or on keyboard actions. Also add the Hylo layout rules: `max-w-6xl` column, `PageHeader`, `Stat`, `EmptyState`, segmented controls, underline tabs, and the Resources menu.

## Verification
- In `seeker/`: `bun run typecheck`, `lint`, `test`, `format`, `format:check` and `build` all exit 0. Run each as `cmd > /tmp/ux-<n>.txt 2>&1 < /dev/null`.
- Grep check: no new hex or `rgb(` values in changed files. `animate-pulse` is gone from `components/`. Every new keyframe has a reduced-motion override.
- Visual check:
  - `bun run start -p 3100` (never port 3000). Take headless screenshots at 1440×1000 of `/`, `/pools`, `/rewards`, `/swap`, `/cantle`, `/security`, `/docs` into `/Users/amansatyawani/Desktop/cantle-app/.agents/tasks/ux/screens/after-*.png`.
  - Capture the loading state for `/`: block `/api/*` or throttle with a route interception in the headless browser, and screenshot `loading-dashboard.png`. Confirm that skeleton rows match the loaded row height, and that the page height difference between the loading and loaded states is under 8px for the table region.
  - Compare against the "before" screenshots in `/Users/amansatyawani/Desktop/cantle-app/.agents/tasks/launch/screens/`.
- Feel check: in the headless browser, set `prefers-reduced-motion: reduce` and confirm there is no transform or shimmer. Confirm the enter animation does not replay after a 20s refetch, by waiting or calling `queryClient.invalidateQueries` and checking `getAnimations()` is empty on the table body.
- Kill every server and browser you start (kill by PID, confirm with `ps`).

## Commits (on `foundation`)
1. `feat(ui): motion tokens, calm skeleton shimmer and first-load fade`
2. `feat(ui): Hylo-style page structure: centered column, page header, stats, empty states`
3. `feat(ui): shape-matched loading skeletons across data views`
4. `feat(ui): quieter nav with Resources menu, underline tabs and overlay easing`
5. `docs(steering): motion and layout rules`

Then merge into `main` locally the way the release merge was done. In `/Users/amansatyawani/Desktop/rwa-borrowing-solana`: `git checkout main && git merge --no-ff foundation -m "merge: Hylo-style structure and motion" && git checkout marketing`. Never push.
