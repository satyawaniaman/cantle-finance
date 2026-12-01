---
name: add-xstock-or-market
description: Add a new xStock (Launch_Ticker) or protocol market entry to the registries, with its logo and the correct "Kamino only" tagging, then verify with the live check scripts.
---

# Add an xStock or market

## When to use

Use this when Cantle adds a new tokenized-stock ticker to the launch set, or
wires an existing ticker onto a protocol it wasn't previously listed on
(Kamino and/or Jupiter Lend).

## Steps

1. **Add the xstocks registry entry.** In `lib/jupiter/xstocks.ts`, add (or
   edit) the `XStock` entry: `symbol` (the `LaunchTicker` union member),
   `name`, `mint`, `decimals`, `tokenProgram` (`"token-2022"` or `"token"`),
   `category` (`"stocks"` or `"indices"`), and `protocols` — the array of
   `"kamino" | "jupiter"` the ticker is actually live on. Don't add a
   protocol until the reserve/vault below actually exists.
2. **Add the protocol entries.**
   - Kamino: add the collateral reserve address to
     `KAMINO_ALLOWED_RESERVES` in `lib/kamino/reserves.ts`, matching the
     live Kamino xStocks market. Reserves for the Kamino Main market go in
     that market's own registry entry, never in the xStocks list.
   - Jupiter Lend: add an entry to `XSTOCK_BORROW_VAULTS` in
     `lib/jupiter/borrow.ts` with the vault id, `collateralMint`, and borrow
     mint (`USDC_MINT`), matching `https://api.jup.ag/lend/v1/borrow/vaults`.
3. **Add the logo.** Place `public/logos/<ticker-lowercase>.png` (e.g.
   `public/logos/newx.png` for `NEWx`). Every `LaunchTicker` must have a
   matching logo file — the UI has no other fallback for the foundation
   phase.
4. **Never hardcode the "Kamino only" tag.** The tag is derived from
   `isKaminoOnly(x)` (true when `protocols` doesn't include `"jupiter"`),
   not a second list. If you're editing UI that shows this tag, call
   `isKaminoOnly`, don't duplicate its logic.
5. **Run the live checks.** `bun run check:kamino` and `bun run check:jupiter`
   (see `write-live-check-script/SKILL.md`). Both must exit 0 — a nonzero
   exit means the registry entry doesn't match the live market/API and needs
   correcting before merge.
6. **Update `product.md`'s Launch_Tickers table** if this changes the launch
   set (Planner-owned file — flag it rather than editing it yourself if
   you're an Executor).
