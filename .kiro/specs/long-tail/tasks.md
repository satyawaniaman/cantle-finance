# Long Tail Task_Cards

Read `plan.md` first. One card = one Devin session = one branch `lt/<card-id>`
off `main` = one PR to `main`. Cards in the same wave own disjoint files and
run in parallel. If a card needs a file another card owns, stop and write a
blocker note in the PR description instead of editing it.

Done_Gate, web (`cantle-finance`): `bun run typecheck`, `bun run lint`,
`bun run format`, and `bun test` for anything touching tx, fees or math.
Done_Gate, mobile (`cantle-mobile`): `bunx tsc --noEmit`, `bun run lint:check`,
`bun run format:check`, `bunx expo prebuild -p android --no-install` succeeds
(then discard `/android`, it is gitignored).

Every PR: screenshots or a screen recording for UI changes, a short "How to
test" section, no secrets, no `.env*` other than `.env.example`.

---

## Wave 1 (D1, 11 Dec)

### W1 · Coingecko server client and proxy · web

- Goal: one typed, cached, server-only Coingecko layer that web pages and the
  mobile app both use.
- Owns: `lib/coingecko/**`, `app/api/cg/**`, the `COINGECKO_*` entries in
  `lib/env/**`.
- Read first: `docs/integrations/coingecko-kit.md`, `plan.md` data map,
  `lib/env/`, `lib/http/`, `app/api/stocks/route.ts`, `lib/stocks/` (registry
  of 549 assets / 733 variants with mints), the `rwa-analytics` recipe
  `calls.js` + `xray.json`.
- Produces:
  - `lib/coingecko/client.ts`: `cgFetch<T>(path, params, { revalidate })`,
    header `x-cg-pro-api-key`, timeouts, typed errors, never logs the key.
  - `lib/coingecko/rwa.ts`: map Cantle registry tickers to Coingecko RWA ids
    (`/rwas/list` symbol/name match, plus a checked-in override map for misses).
  - Routes (JSON, `Cache-Control` set, input validated with zod, per-IP rate
    limit from `lib/http`):
    - `GET /api/cg/stocks` list: ticker, name, logo, variants[{issuer, mint,
      price, change24h, liquidityUsd}], referencePrice, premiumBps (Cantle-computed).
    - `GET /api/cg/stocks/[ticker]` detail: the above + topPools, token info
      (mint/freeze authority, holders count), top holders summary.
    - `GET /api/cg/ohlcv?pool=&tf=&limit=` and
      `GET /api/cg/reference-chart?ticker=&days=`.
    - `GET /api/cg/prices?mints=` batch (≤30 mints), for alerts.
    - `GET /api/cg/wallet/[address]` balances + PnL (Solana only).
  - Types exported from `lib/coingecko/types.ts`; copy them verbatim into the
    mobile repo in M1/M2 (`src/lib/api/types.ts`).
  - `bun test` unit tests for premium math and ticker mapping.
- Acceptance: each route returns real data locally with `COINGECKO_API_KEY`
  set; `grep -r COINGECKO_API_KEY` finds it only in server code; route list
  and sample responses in the PR. Record which Cantle tickers have no RWA match.

### W2 · Mobile support routes · web

- Goal: everything the APK needs from the server besides Coingecko, with no
  key on the device.
- Owns: `app/api/rpc/**`, `app/api/tx/**`, `app/api/m/**`, `lib/mobile/**`.
- Read first: `app/api/swap/{quote,build,execute}/route.ts`,
  `app/api/lend/build/route.ts`, `lib/solana/`, `proxy.ts`, `solana-tx-rules.md`.
- Produces:
  - `POST /api/rpc`: JSON-RPC relay to `SOLANA_RPC_URL` with a method allowlist
    (`getBalance`, `getTokenAccountsByOwner`, `getLatestBlockhash`,
    `getSignatureStatuses`, `getAccountInfo`, `getMultipleAccounts`,
    `sendTransaction`, `simulateTransaction`, `getSignaturesForAddress`), body
    size cap, rate limit.
  - `GET /api/tx/status?sig=&lastValidBlockHeight=` for blockhash-based
    confirmation from mobile.
  - `GET /api/m/config`: app config the APK reads at start (cluster, feature
    flags, fee bps for display, min app version, ToS version).
  - A doc `docs/integrations/mobile-api.md` listing every route the APK calls
    (including the existing swap/lend ones) with request/response examples.
- Acceptance: curl examples in the PR; disallowed RPC methods return 403;
  geo/sanctions rules in `proxy.ts` still apply to these routes.

### M1 · Mobile foundation · mobile

- Goal: the Cantle shell everything else plugs into, polished from day one.
- Owns: `app.json`, `package.json`, `bun.lock`, `src/app/_layout.tsx`,
  `src/app/(tabs)/_layout.tsx`, `src/theme/**`, `src/lib/api/**`,
  `src/components/ui/**`, `src/fixtures/**`, `global.css`/Uniwind config.
- Read first: `AGENTS.md`, `docs/plan.md`, web `app/globals.css` +
  `.kiro/steering/design.md` (tokens), template `src/features/**`.
- Produces:
  - Brand: name "Cantle", package `com.cantlefinance.mobile` (already set),
    scheme `cantle`, dark only, splash + adaptive icon from web `public/brand/`.
  - Theme tokens ported to Uniwind/HeroUI Native theme, fonts matching web.
  - Tabs: Markets, Portfolio, Earn, Alerts, Profile. Template "tools" screens
    removed; keep wallet connect + sign-in code paths.
  - `src/lib/api/client.ts`: base URL `EXPO_PUBLIC_API_URL`, typed fetchers,
    React Query hooks skeleton; `EXPO_PUBLIC_USE_FIXTURES=1` serves JSON from
    `src/fixtures/` so UI work never blocks on the server.
  - UI kit: `PriceText` (tabular numerals, signed change), `Sparkline`,
    `Skeleton`, `EmptyState`, `ErrorState`, `CoingeckoAttribution`,
    `BottomSheet` wrapper, `TokenAvatar` (expo-image).
  - Chart spike result (victory-native vs svg fallback) committed as
    `src/components/chart/PriceChart.tsx` with scrub + haptic tick.
  - All new deps installed in this card only.
- Acceptance: Done_Gate; app boots in fixtures mode with all five tabs, connect
  wallet works with Fake Wallet; screen recording in the PR.

---

## Wave 2 (D2, 12 Dec) — needs W1 types (fixtures OK until W1 merges)

### W3 · Web stocks on Coingecko · web

- Owns: `components/stocks/**`, `app/(app)/stocks/**`, `hooks/use-stocks.ts`.
- Goal: the web stock list and detail pages use `/api/cg/*`: price vs
  reference, premium/discount (labelled Cantle-computed), OHLCV chart,
  top pools/liquidity, token safety facts, "Data by CoinGecko API".
  Also fix the 4.4 note "ticker 404 shows generic 404".
- Acceptance: Done_Gate; before/after screenshots of `/stocks` and
  `/stocks/NVDA`.

### M2 · Markets and asset detail · mobile

- Owns: `src/app/(tabs)/markets/**`, `src/app/asset/**`, `src/features/markets/**`.
- Goal: Markets list (search, issuer filter chips, sort by change/liquidity,
  sparkline, FlashList), asset screen (big price, chart with timeframes,
  reference price + premium, issuers' variants, liquidity, mint/freeze
  authority and holder facts in plain language), Buy/Sell buttons opening M3.
- Acceptance: Done_Gate; works in fixtures and live mode; recording.

### M3 · Trade flow and sign-in · mobile

- Owns: `src/features/trade/**`, `src/app/trade/**`, `src/features/auth/**`.
- Connect: Seeker Connect (`@solana-mobile/seeker-connect-react-native`, provider
  ported from the `expo-kit-minimal` template) as the primary button on a Seeker
  (`expo-device` model check), the template's plain MWA connect everywhere else
  (emulator + Fake Wallet, which judges may use). Both paths must sign. M3 owns
  the dependency commit for this package.
- Goal: connect → Sign-In-With-Solana message (judges can sign without
  funds) → trade bottom sheet: amount, quote from `/api/swap/quote`, preview
  (price, fees as separate lines, venue), build via `/api/swap/build`, sign via
  MWA, send (MWA signAndSend or `/api/swap/execute` for RFQ orders), confirm
  via `/api/tx/status`, success haptic + explorer link. First-run ToS and
  jurisdiction attestation screen mirroring web copy.
- Acceptance: Done_Gate; SIWS works with Fake Wallet; a real swap is never
  sent by the agent (user tests on device).

---

## Wave 3 (D3, 13 Dec)

### M4 · Portfolio and Seeker · mobile

- Owns: `src/app/(tabs)/portfolio/**`, `src/app/(tabs)/profile/**`,
  `src/features/portfolio/**`.
- Goal: total value, holdings (stocks first), PnL from `/api/cg/wallet`,
  pull-to-refresh; Profile with SKR domain + Seeker Genesis Token badge
  (template hooks), cluster/app info, disconnect.

### M5 · Alerts and QR scan · mobile

- Owns: `src/app/(tabs)/alerts/**`, `src/features/alerts/**`,
  `src/features/scan/**`, `src/app/scan/**`.
- Goal: create alerts (price above/below, premium above/below) stored in
  MMKV; `expo-background-task` polls `/api/cg/prices` (min interval Android
  allows) and fires `expo-notifications`; tapping opens `cantle://trade/<ticker>`
  prefilled. Scan screen (`expo-camera`) reads a mint or wallet QR and routes
  to asset or portfolio lookup. Alert-firing demo mode for the video.

### M6 · Earn (lending) · mobile

- Owns: `src/app/(tabs)/earn/**`, `src/features/earn/**`.
- Goal: list Kamino / Jupiter Earn markets from `/api/markets`, deposit and
  withdraw via `/api/lend/build` + MWA in the same sheet pattern as M3,
  positions from `/api/positions`. Borrow/repay only if time remains.

### W4 · Web polish and README · web

- Owns: `README.md`, `components/swap/**`, `app/(app)/swap/**`.
- Goal: the 4.4 polish notes (compact detail-rail form, stock-token duplicate
  balances), README hackathon sections (see S1) for the web repo.

---

## Wave 4 (D4, 14 Dec)

### U1 · Mobile polish pass · mobile

- Owns: anything under `src/` after M2–M6 merge (sole owner that day).
- Goal: consistency sweep: spacing, typography, motion, haptics, loading,
  empty and error states, small-screen layout, accessibility labels,
  attribution on every Coingecko surface. Capture 4 store-quality screenshots.

### D1 · Deploy web · web

- Owns: `vercel.json`, `docs/integrations/vercel.md`.
- Goal: Vercel production at `cantlefinance.xyz` with all env vars (names in
  `.env.example`), `bun run check:launch` passes, smoke-test every route in
  `docs/integrations/mobile-api.md`.

### D2 · APK release · mobile

- Owns: `eas.json`, `README.md`.
- Goal: EAS `preview` profile building an installable APK with
  `EXPO_PUBLIC_API_URL=https://cantlefinance.xyz`, GitHub release `v1.0.0`
  with the APK attached, linked from the README. Verify `strings` on the APK
  finds no `CG-` key or Helius key.

---

## Wave 5 (D5, 15 Dec)

### S1 · Submission · both

- READMEs: setup steps, `.env.example`, "How Coingecko API is used" (endpoint
  per screen), "How Solana Mobile is used" (MWA, SIWS, Seeker Genesis Token,
  SKR), 2–4 screenshots/GIFs, "Built during Long Tail (from 1 Dec)" section,
  APK link, demo video link, credits (template, percolator-mobile if derived).
- 3-minute demo script: alert fires → tap → prefilled trade → sign with
  biometrics → confirmed → portfolio updates; asset page with premium vs
  real stock; Seeker badge.
- User: make repos public, record video, submit.

## Stretch (only if a wave finishes early)

- Android home-screen widget with watched tickers (`react-native-android-widget`).
- dApp Store publishing prep (`solana-mobile-publishing` skill).
- Server-side push (Expo push tokens + Vercel cron) to replace background polling.
