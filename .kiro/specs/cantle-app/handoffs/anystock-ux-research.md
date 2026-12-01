# Anystock UX research for Cantle

Date: 2026-12-01
Scope: `https://app.anystock.xyz/stocks` and directly linked app surfaces (`/stocks/AAPL`, `/swap`, `/portfolio`, `/issuers`, `/issuers/ondo`). Landing page intentionally skipped.

Method:
- Disconnected/public crawl in Safarier profile `cantle-finance` by the fresh research agent.
- Connected-state walkthrough in the user's Vivaldi session, using the already connected wallet. No signatures, transactions, messages, trades, deposits, or approvals were performed.
- The wallet was then signed out through Anystock's own account menu, as authorized, and disconnected states were captured.
- Wallet evidence is truncated only: `F41o…48og`.

Artifacts:
- Fresh-agent log: `.agents/tasks/anystock-ux/research-log.md`
- Extracted data: `.agents/tasks/anystock-ux/issuer-inventory.md`, `.agents/tasks/anystock-ux/token-inventory.csv`
- Vivaldi screenshots: `.agents/tasks/anystock-ux/vivaldi/`

## Executive summary

Anystock's core UX idea is not “a list of tokens.” It is **one real asset, many issuer/chain token representations**. The product consistently frames the underlying real share as the source of truth, then treats every token as a claim whose issuer, chain, backing ratio, freshness, depth, and deviation from fair value must be proven.

That is the important thing Cantle should copy. The orange/black visual language is secondary.

The bare-minimum product model implied by Anystock is:

1. **Real asset first**: AAPL/NVDA/SPY is the primary object, not AAPLx or AAPLon.
2. **Issuer × chain variant second**: each token is a separate tradable representation with its own contract/mint, issuer, chain, backing multiplier, verification status, liquidity, and price.
3. **Verified-only routing**: anything that cannot be tied to an issuer's official list is visible at most as unverified diagnostics, never counted as verified supply and never routed.
4. **Public before wallet**: market data, asset detail, issuer risk information, and even the trade form remain visible disconnected; connection is only required for balances, routes, portfolio, and execution.
5. **Route transparency**: quotes are ranked by real shares received, not raw token amount, because backing multipliers can differ.
6. **Risk education is part of the product**: issuer pages explain custody, insolvency, voting, dividends, redemption, transfer, eligibility, and hours in plain language.

## Inventory observed

From the public embedded catalog extraction:

- 44 real assets
- 6 issuers
- 5 chains
- 243 token entries total
- 240 verified tokens; 3 unverified xStocks BNB entries
- 40 stocks + 4 ETFs
- Includes pre-IPO/private names such as Anthropic, SpaceX, Cerebras

Issuer/chain matrix:

| Issuer | Assets | Tokens | Chains |
|---|---:|---:|---|
| Ondo | 42 | 83 | Solana, Ethereum, BNB |
| Robinhood | 39 | 39 | Robinhood Chain |
| xStocks/Backed | 22 | 33 | Solana, Ethereum, BNB |
| Coinbase | 31 | 31 | Base |
| bStocks/BTech | 29 | 29 | BNB |
| Backpack | 28 | 28 | Solana |

Chain totals:

| Chain | Tokens | Issuers present |
|---|---:|---|
| Solana | 90 | Backpack, Ondo, xStocks |
| BNB | 49 | bStocks, Ondo, xStocks |
| Robinhood Chain | 39 | Robinhood |
| Ethereum | 34 | Ondo, xStocks |
| Base | 31 | Coinbase |

Coverage notes:

- 15 assets are covered by all 6 issuers.
- 10 assets are covered by 5 issuers.
- Some assets are single-issuer only.
- Solana is the only chain present for every one of the 44 real assets in some form.

## UX and design findings by surface

### 1. Stocks index

Visual/UX pattern:

- Floating pill nav, centered, dark translucent.
- Hero uses very large mixed typography: bold grotesque plus italic serif.
- Animated halftone particle wave field fills the hero background.
- Headline metrics use animated odometer digits: “240 tokens across 5 chains claim to be 44 real assets.”
- The copy immediately explains the mental model: tokens “claim to be” real assets, and Anystock checks each against the real share.
- Search is prominent with a ⌘K hint.
- Chain and issuer filters are icon-only grouped toggles.
- Table rows are large and spacious, each linking to an asset detail page.
- Row identity is the real asset: legal name, ticker, logo, issuer/chain variant count (“6 on 4”), 7d sparkline, 24h move, price.

Notable behavior:

- 44 rows, no pagination.
- Search is instant/client-side.
- Empty search state is a simple muted “No asset matches.”
- ETF rows can show em-dash for missing/irrelevant 24h change rather than inventing data.
- Prices update frequently.
- Both nav and filter bar are sticky; rows can visually slide underneath them. This sometimes looks messy.

Design lessons for Cantle:

- Use underlying asset identity as the row object.
- Show variant coverage compactly with overlapping issuer/chain icons plus counts.
- Keep search fast and keyboard-first.
- Do not copy the sticky-overlap flaw; use stronger backdrop opacity or layout spacing.
- Icon-only filters are compact but hurt clarity. Cantle should use labels or accessible tooltips.
- Motion is brand-defining, but critical numbers must not depend entirely on animation.

### 2. Loading states

Observed loading patterns:

- Full-app/page boot: black canvas, centered orange asterisk mark, small “Loading…” and playful subcopy “Inking the mark…”
- Portfolio loading: same mark with “Loading your stocks…” and “Counting real shares, one by one…”
- Quote loading: form remains live while rate/fee/ETA rows render as skeleton bars.
- Account popover loading: balance area skeleton plus “Reading your wallets…”
- Token picker user-wallet section initially shows skeleton rows, then falls back to “Popular” when there are no user tokens.
- Index counters/prices animate from zero upward through odometer digits.

Important caution:

- In a hidden/background tab, rAF is paused and some animated text/price visuals can remain invisible or stuck at zero. Cantle should always render real static values underneath animation and only enhance them with motion.
- Loading copy is charming, but the skeleton structure matters more: the page shape should not jump.

### 3. Asset detail page (`/stocks/AAPL`)

This is the strongest product surface.

Key pattern:

- Page headline price is explicitly labelled **“Fair value of one real share.”** It is not pretending any one token is the asset.
- 24h change is shown as a compact colored pill with percent and absolute dollar movement.
- Chart card uses 1D/1W/1M/3M/1Y segmented control.
- Trade card is sticky in the right column while the research content scrolls.
- Trade card disconnected CTA: “Connect wallet to swap AAPL.”
- Trust copy below: “anystock never moves your funds. You approve every step in your own wallet.”

Research modules:

- About cards summarize:
  - “10 tokens from 6 issuers on 5 chains”
  - closest token to fair value, including issuer+chain
  - reported depth across tradable tokens
- Fear & greed gauge with timestamp and expandable “What drives it” signals.
- Signals are plain-language and educational: funding, perp vs oracle, 24h move, token price vs fair value.
- “Every token” table compares issuer variants by:
  - issuer/token/chain
  - price per real share
  - premium/discount vs fair value
  - depth
- Rows expose explorer links and copy-contract controls.
- Unquoted variants are not hidden. An expander shows them with em-dashes and plain reasons such as “Missing data” or “Issuer fingerprint mismatch.”
- Footer metadata includes ISIN plus Yahoo/Google/SEC links.

This is the clearest UX Cantle needs: an asset page should answer “what is the real asset?”, “which representations exist?”, “which one is closest to fair value?”, “which one is liquid?”, and “why is anything excluded?”

### 4. Swap page

Disconnected behavior:

- Market/asset context remains visible.
- User can see and edit the trade form.
- No personal balances or routes are shown.
- Routes panel empty state says, in effect: connect to see every route for this trade, ranked by real shares.
- CTA becomes “Connect wallet to swap NVDAx.”
- The previously entered amount persisted through logout in the local session.

Connected behavior:

- Left card is the familiar pay/get swap form.
- Once an amount is entered, a right-side “Routes” panel appears.
- Routes are “ranked by real shares,” not raw token output.
- Quote metadata includes rate, fees, ETA, and next-quote countdown.
- Quotes refresh quickly; the best venue changed during observation.
- In one NVDAx quote, four Solana venues/aggregators were compared: OKX, Titan, Jupiter, DFlow.
- The best quote can change by small fractions of a percent; the UI displays “−0.024% vs best” style deltas.
- Route context card shows the underlying real asset price/chart plus issuer, chain, and shares/token multiplier.
- If balance is insufficient, the CTA becomes “Deposit USDC” and copy says exactly how much the connected wallet lacks.

Token picker:

- Search supports name/ticker/pasted address.
- Chain filter chips sit above results.
- “Your tokens” appears first when present; otherwise the section becomes “Popular.”
- Token rows are **issuer/chain variants**, not merely assets: e.g. NVIDIA Robinhood token on Robinhood Chain, NVDA Ondo tokenized on Solana/Ethereum/BNB, NVIDIA Coinbase on Base, NVIDIA xStock on Solana.
- Rows include issuer, chain, symbol suffix, and truncated address/mint.
- Solana filter reduced the tokenized-stock list to 90 entries.
- Current selection gets a checkmark.

This is the biggest gap between Anystock and Cantle's current swap UX.

### 5. Portfolio

Disconnected:

- Centered empty-state card: “Your portfolio” / “Connect a wallet to see the stocks you own.”
- Primary Connect button and secondary “Buy your first stock” action.
- No fake zero portfolio before connection.

Connected loading:

- Dedicated full-page loader: “Loading your stocks…” / “Counting real shares, one by one…”

Connected empty/small portfolio:

- Total balance large at top.
- “Fund your account” CTA directly under it.
- “Updated just now” freshness note with refresh affordance.
- If no tokenized stocks: “No stocks in your wallets yet. Your first one shows up here as soon as it lands.”
- “Cash & crypto” section remains useful even when there are no stock positions.
- Solana row expands to show where the balance is held by chain.

This is a good model for Cantle's account/portfolio separation: connection state determines personal data, but the page still explains the next action.

### 6. Issuer index and issuer detail

Issuer index:

- “Who stands behind every token” / “The issuers”
- 6 issuer cards.
- Each card explains the issuer in plain language and shows assets, tokens, chains.
- Footer copy: only tokens tied to the issuer's official list are counted; unproven tokens are never counted and never routed.

Issuer detail (`/issuers/ondo`):

- Header includes issuer brand, official site/docs/social links.
- Stats: assets, tokens, ready-to-trade depth, token count per chain.
- “What you hold” section is the key trust feature. It summarizes issuer documentation with a checked date.
- Risk/legal rows cover holding, custody, insolvency, voting, dividends, fees, redemption, eligibility, transfers, hours.
- A disclaimer says information only; check with issuer before relying on it.
- Asset table is sorted “easiest to trade first,” with price per share, premium/discount vs fair value, and depth.
- Filter pills distinguish all assets from currently priced assets.
- Footnote: missing fresh prices render as “—” because they would rather show nothing than stale data.

For Cantle, issuer pages are not optional education if multi-issuer support is real. They are how users understand what they actually hold.

### 7. Connect/account UX

Anystock uses Privy.

Connect modal:

- White Privy modal over blurred/dimmed app.
- Login/signup options include last-used Backpack, email, Google, Twitter, wallet, passkey.
- Wallet selection screen supports search across hundreds of wallets and shows Phantom, MetaMask, Solflare, Backpack, Coinbase Wallet with chain-type icons.

Connected nav/account:

- Nav Connect pill becomes a wallet pill: identicon + truncated address + chevron.
- Account popover includes:
  - truncated address + copy
  - total balance
  - updated time / wallet count / open portfolio link
  - Deposit primary button
  - Buy a stock secondary button
  - History row for swaps/cross-chain orders
  - Wallets section with chain rows
  - Wallet settings and Log out footer
- After logout the nav immediately returns to a white “Connect” pill while public market content remains visible.

This maps very closely to Cantle's existing Privy direction. Cantle does not need to reinvent authentication; it needs the same clarity around account state, balances, history, and logout.

## Connected vs disconnected behavior matrix

| Surface | Disconnected | Connected |
|---|---|---|
| Nav | White “Connect” pill | Identicon + truncated address + chevron |
| Stocks index | Fully browsable public market data | Same public market data; no meaningful personalization observed |
| Asset detail | Chart/research visible; trade form visible; CTA says connect wallet | Same research; balances/quote/routes become available |
| Swap | Form visible, but routes panel is connect empty-state | Routes panel compares live routes and balances determine CTA |
| Portfolio | Explicit connect empty state, no fake zeros | Loads wallet balances and cash/crypto inventory |
| Account menu | Not present | Balance, deposit, buy, history, wallets, settings, logout |
| Token picker | Public catalog accessible | Adds user-token prioritization/loading, then falls back to popular |
| Execution | Blocked without signing | Still user-approved step-by-step; app copy stresses non-custody |

## Cantle gap analysis

Current Cantle state relevant to this comparison:

- `seeker/lib/jupiter/xstocks.ts` has 10 launch tickers only.
- Every launch ticker is Backed/xStocks issuance.
- All are Solana Token-2022 mints.
- `TokenRef` has symbol/name/mint/decimals/tokenProgram/logo but no issuer, chain, real-asset ISIN, backing multiplier, verification/proof, or freshness semantics.
- Swap tokens are a flat mint list (`visibleSwapTokens`), not real assets with issuer/chain variants.
- Swap UI gets one Jupiter quote rather than a ranked multi-route panel.
- There is no issuer registry, issuer detail surface, fair-value comparison, depth comparison, or unquoted-token diagnostic model.

So multi-issuer support is not a small token-list expansion. It is a data-model and product-model change.

## What “support all issuers” should mean for Cantle

Minimum acceptable meaning:

1. Cantle knows the six issuers as first-class registry entities:
   - Backpack Securities
   - Ondo Global Markets
   - Robinhood
   - xStocks/Backed
   - bStocks/BTech
   - Coinbase
2. Cantle separates:
   - `RealAsset` — ticker, legal name, kind, ISIN, reference price/fair value
   - `TokenVariant` — issuer, chain, mint/address, symbol, decimals, token program, multiplier, status, proof, freshness, depth, price per real share
   - `Issuer` — legal/product description, official list source, docs, risk fields, chains supported
   - `Chain` — execution capability and display metadata
3. Every xStock currently in Cantle becomes one `TokenVariant` of a real asset, not the asset itself.
4. UI never collapses issuer variants into a single bare ticker unless a route has already been selected.
5. Verification is explicit:
   - verified official-list tokens can be counted/routed
   - unverified/mismatched tokens are excluded and explained
6. Price display distinguishes:
   - fair value of the real share
   - token price per real share
   - premium/discount vs fair value
7. If a value is stale/missing, Cantle shows “—” and the reason rather than stale numbers.

## Important scope warning

“Catalog support” and “execution support” are different.

Cantle is currently a Solana execution app with a Solana signing path. Anystock-like execution across Solana, Robinhood Chain, Base, BNB, and Ethereum is a much larger expansion involving multi-chain wallets, cross-chain routes, bridges/venues, chain-specific signing, and chain-specific portfolio inventory.

A sensible phased interpretation is:

- **Phase 1 — issuer-complete market data**: all issuers/chains represented in registry and UI, with verification/proof/depth/fair-value data.
- **Phase 2 — Solana execution parity**: execute verified Solana variants across Backpack, Ondo, xStocks and compare Solana routes/venues.
- **Phase 3 — cross-chain execution**: add non-Solana wallet/signing and routing for Robinhood Chain, Base, BNB, Ethereum.

If the product requirement is truly Anystock-like execution on every chain, that is not a UI task; it is a multi-chain trading architecture.

## UX recommendations for Cantle

Priority order:

1. **Rebuild the token model around real assets and variants.** This is the blocker for everything else.
2. **Add issuer metadata and verification proof to the registry.** Include official-list source, fingerprint/check time, status, reasons, chain, contract, multiplier.
3. **Change swap token selection into a two-level model:** choose real asset first, then display/select exact issuer+chain variant or let “best route” choose while showing the choice.
4. **Add a routes panel to swap.** Show venue, amount in real shares, token variant, issuer, chain, fee, ETA, confidence, and refresh countdown.
5. **Create asset detail pages.** Minimum modules: fair-value header, chart, sticky trade card, variant comparison table, missing-data diagnostics, issuer links.
6. **Create issuer pages.** Minimum modules: issuer summary, chains/assets/tokens, custody/redemption/eligibility risk fields, asset table.
7. **Adopt Anystock's disconnected posture.** Public browsing and form exploration should work disconnected; personal balances/routes/portfolio appear only after connection.
8. **Use explicit empty states.** No fake zeros. Missing data gets em-dash plus reason.
9. **Keep trust copy near execution.** “Cantle never moves your funds. You approve every step in your wallet.”
10. **Show freshness everywhere.** Quote age, price time, issuer-list checked date, portfolio updated time.
11. **Rank routes by real shares.** Never rank by raw token amount when backing multipliers/rebasing exist.
12. **Use motion as enhancement, not identity.** Static values must exist even if animation never runs or reduced-motion is enabled.

## Design elements worth adapting, not copying wholesale

Worth adapting:

- Underlying-asset-first information architecture
- Compact overlapping issuer/chain icon clusters
- Real-asset detail page with sticky trade panel
- “Every token” comparison table
- Route comparison side panel
- Human plain-language issuer risk cards
- Playful loading copy combined with shape-matched skeletons
- Odometer-style numeric transitions, if implemented accessibly
- Keyboard-first asset search

Do not copy blindly:

- Orange/black palette; Cantle already has its own brand system
- Icon-only chain/issuer filters without labels
- Sticky bars that obscure table rows
- Large empty hero gaps
- Critical content dependent on rAF/canvas visibility
- Dense visual noise where particles compete with data
- Barely visible footer links

## Open implementation questions for the user/product

1. Does “support all issuers” mean display/catalog support for all chains, or executable trading on all chains?
2. Should Cantle expose issuer choice manually, or default to best-route abstraction with an expandable issuer selector?
3. Are non-Solana tokens acceptable as view-only initially?
4. Which official issuer lists are canonical enough to automate against, and how often should fingerprints be checked?
5. Do we need cross-chain portfolio inventory before cross-chain execution?
6. Should pre-IPO/private assets be in scope, or only public equities/ETFs initially?

## Bottom line

Anystock's advantage is conceptual clarity. It teaches the user that tokenized stocks are not interchangeable tickers; they are issuer-specific claims with chain-specific liquidity and risk. Cantle should adopt that model before adding more tokens.

The minimum viable design direction is: real asset registry + issuer/chain variant registry + verification/proof metadata + variant-aware swap picker + fair-value/depth comparison + issuer trust pages. Without those pieces, “supporting all issuers” would only be a longer token list, which would miss the point.
