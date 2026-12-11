# Long Tail hackathon plan: Cantle Mobile + Cantle Web

Deadline: **15 Dec 2026, 23:59 UTC**. Track: **Seeker Mobile Apps with Coingecko Data**
(https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data).
Task cards: `tasks.md`. Devin session prompts: `devin-prompts.md`.

## Product

**Cantle: tokenized stocks in your pocket.** A native Android app for Seeker where
you find tokenized stocks on Solana (xStocks, Ondo, Backpack), see each token's
price against the real stock, its premium or discount and its liquidity (all from
Coingecko), get a push alert when the price or premium crosses your line, and buy
or sell in one tap through Mobile Wallet Adapter. Lending (Kamino / Jupiter Earn)
is in the app too. The web app at `cantlefinance.xyz` is the same product on
desktop and is the backend that holds every API key.

Why it only makes sense on a phone: background price/premium alerts with a
notification that opens a prefilled trade, camera QR scan of a mint or wallet
address, biometric wallet signing (Seed Vault), haptics, Seeker badges (SKR
domain, Seeker Genesis Token).

## Repos

| Repo                           | Path                       | What                                                                     |
| ------------------------------ | -------------------------- | ------------------------------------------------------------------------ |
| `satyawaniaman/cantle-finance` | `~/Desktop/cantle-finance` | Next.js 16 web app + API (Coingecko proxy, tx build routes). Bun.        |
| `satyawaniaman/cantle-mobile`  | `~/Desktop/cantle-mobile`  | Expo 58 / RN 0.88 app from the official `expo-kit-wallet` template. Bun. |

Both stay private until submission day, then go public (user action).

## Architecture

```
Cantle Mobile (APK, no secrets)  ──HTTPS──▶  cantlefinance.xyz (Next.js on Vercel)
  MWA connect / SIWS / signAndSend              /api/cg/*    Coingecko proxy (key server-side, cached)
  Background alerts → local notifications       /api/swap/*  Jupiter quote/build/execute (existing)
  Fixtures mode for offline dev                 /api/lend/build, /api/markets, /api/positions (existing)
                                                /api/rpc     allowlisted Solana RPC relay (new)
```

Rules that hold everywhere:

- No API key or RPC key in the APK or in any `EXPO_PUBLIC_*` / `NEXT_PUBLIC_*`
  var except the existing browser-allowlisted Helius URL on web. A leaked key
  disqualifies the entry.
- The server builds unsigned transactions; the wallet signs. Mobile signs only
  through MWA (`@wallet-ui/react-native-kit`). Web keeps `lib/privy/sign.ts`.
- Every screen that shows Coingecko data shows "Data by CoinGecko API"
  (https://brand.coingecko.com/resources/attribution-guide). Anything Cantle
  computes (premium/discount, scores) is labelled as Cantle's, not Coingecko's.
- All web rules in `AGENTS.md` and `.kiro/steering/solana-tx-rules.md` still
  apply (blockhash confirmation, priority fees, bigint amounts, sanctions
  screening before build, fees shown as separate preview lines).

## Coingecko data map

Source of truth: `docs/integrations/coingecko-kit.md` (copy of the official
builder kit). Analyst plan key, base `https://pro-api.coingecko.com/api/v3`,
header `x-cg-pro-api-key`.

| Screen             | Endpoints                                                                                                                                                                                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Markets list       | `/rwas/list`, `/rwas/{id}` (issuer variants + reference price), `/onchain/simple/networks/solana/token_price/{mints}` (price, 24h, liquidity)                                                                                                                       |
| Asset detail       | `/rwas/{id}`, `/rwas/{id}/market_chart` (reference), `/onchain/networks/solana/tokens/{mint}?include=top_pools`, `/onchain/networks/solana/pools/{pool}/ohlcv/{tf}`, `/onchain/networks/solana/tokens/{mint}/info` (mint/freeze authority, holders), `/top_holders` |
| Portfolio          | `/onchain/wallets/{address}/balances?networks=solana`, `/onchain/wallets/{address}/pnl?networks=solana`, `/onchain/networks/solana/tokens/multi/{mints}` (logos)                                                                                                    |
| Alerts             | batch `/onchain/simple/networks/solana/token_price/{mints}` via `/api/cg/prices`                                                                                                                                                                                    |
| Discover (stretch) | `/coins/categories` (tokenization share), `/rwas/issuers/list`, `/news`                                                                                                                                                                                             |

Learn endpoint usage from the official reference recipes (do **not** copy their
UI; reskinned recipes are disqualified):
`github.com/cg-growth/content/tree/main/hackathon-kits/long-tail-builder-kit/site/recipes/`
`rwa-analytics/` (xray.json, calls.js) and `consumer-wallet/` (xray.json, wallet.js).

## Ship-fast stack (use these, don't build them)

Mobile, already in the template:

- `heroui-native` component library (buttons, cards, sheets, inputs, tabs, toasts)
- `uniwind` (Tailwind v4 for RN), `tailwind-variants`
- `@wallet-ui/react-native-kit` (MWA connect, sign-in, sign-and-send), Solana Kit 8
- `@solana-mobile/skr-genesis-token`, `@solana-mobile/skr-domain` (Seeker bonus, hooks exist)
- Seeker Connect: `@solana-mobile/seeker-connect-react-native` (native branded
  `SeekerConnectButton`, launches the Seeker wallet directly, no chooser). Port the
  provider from the official `expo-kit-minimal` template; skill `seeker-connect`.
- `@tanstack/react-query`, `react-native-mmkv`, `react-native-reanimated` 4, `expo-router`
- Solana Mobile agent skills in `.agents/skills/` (solana-mobile, solana-mobile-wallet,
  seeker-*, solana-mobile-publishing) and Coingecko skills

Mobile, add:

- Charts: `victory-native` + `@shopify/react-native-skia` (timebox 1h); fallback a
  `react-native-svg` line/area chart with a Reanimated scrubber
- `expo-haptics`, `expo-notifications`, `expo-background-task` + `expo-task-manager`,
  `expo-camera` (QR), `expo-image`, `@shopify/flash-list`, `expo-linking` deep links
- Stretch: `react-native-android-widget` (home-screen price widget), `expo-local-authentication`
- Pattern reference only: `github.com/dcccrypto/percolator-mobile` (Apache-2.0):
  `src/hooks/useMWA.ts`, tab layout, `components/trade/*`. Rewrite in our style;
  credit it in the README if any file is substantially derived.

Web, already present: shadcn/ui, Base UI, Tailwind 4, TanStack Query, Jupiter and
Kamino builders. Add a small typed `fetch` wrapper in `lib/coingecko/` (Next
`fetch` caching, `revalidate` per endpoint). The `@coingecko/coingecko-typescript`
SDK is optional; its method names are not predictable.

## Design direction (the main judging edge)

Same brand as web: `.kiro/steering/design.md` (dark navy `#0E0E24`, card
`#14163A`, Cantle orange `#FF5522`, near-invisible motion). Mobile-specific:

- Feel references: Robinhood (asset page, big price + chart scrub), Phantom
  (wallet polish), Revolut stocks (lists). Calm, dense where it matters, nothing
  gimmicky.
- One primary action per screen; trade and lend actions open in a bottom sheet
  with a clear preview (amount, price, fees as separate lines, route/venue).
- Big tabular-numeral prices; green/red only for change, always with a sign.
- Skeletons for every load, pull-to-refresh, empty and error states with a
  retry. Haptic tick on chart scrub, success haptic on a confirmed transaction.
- 8pt spacing grid, 44pt minimum touch targets, one icon set.
- Dark only. Test on a 6.4" Android screen (Seeker size) and a small 5.8" one.

## Timeline

| Day | Date   | Web                                                    | Mobile                                           |
| --- | ------ | ------------------------------------------------------ | ------------------------------------------------ |
| D1  | 11 Dec | W1 Coingecko proxy, W2 mobile support routes           | M1 foundation, theme, nav, fixtures, chart spike |
| D2  | 12 Dec | W3 web stocks on Coingecko                             | M2 markets + asset, M3 trade + SIWS              |
| D3  | 13 Dec | W4 web polish + README                                 | M4 portfolio + Seeker, M5 alerts + QR, M6 earn   |
| D4  | 14 Dec | D1 deploy to Vercel production                         | U1 polish pass, D2 APK release                   |
| D5  | 15 Dec | S1 READMEs, screenshots, demo video, go public, submit |                                                  |

## User actions (only the user can do these)

1. Devin: give the Devin GitHub app access to both repos; add Devin secrets
   `COINGECKO_API_KEY`, `SOLANA_RPC_URL` (Helius server key),
   `NEXT_PUBLIC_SOLANA_RPC_URL`, `NEXT_PUBLIC_PRIVY_APP_ID`, `EXPO_TOKEN`, and
   for D1 `VERCEL_TOKEN`.
2. Expo account + `EXPO_TOKEN` for EAS cloud builds (Java is not installed
   locally; EAS builds in the cloud).
3. Vercel project at the `cantle-finance` repo root; domain `cantlefinance.xyz`.
4. Install Fake Wallet / Phantom / Solflare on an Android phone (or a Seeker) to
   test the APK; record the demo video.
5. Replace the mock entity in `components/marketing/company.ts`.
6. Submission day: make both repos public, submit on Superteam Earn.
