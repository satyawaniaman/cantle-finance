# Mobile API

Base URL: `https://cantlefinance.xyz` (or `http://localhost:3000` in local
development). This is the server contract used by the Cantle Android/APK.

The APK carries **no secrets**. CoinGecko, Jupiter, Chainalysis, and the
server Solana RPC key stay on the web server. Mobile talks only to these
Cantle routes; the wallet signs transactions through Mobile Wallet Adapter
(MWA). The server never signs a transaction.

## Conventions

- JSON only. On-chain integer amounts are decimal strings, never floats.
- `termsVersion` is not hardcoded in the app. Read it from `GET /api/m/config`
  after the user accepts the current Terms and send it in every build request.
- Every build response is unsigned transaction data plus an authoritative
  preview. Cantle, venue, priority, rent, and origination/platform fees are
  separate preview lines.
- API errors use:

```json
{
  "error": "invalid_request",
  "message": "The request was not valid."
}
```

- `401` is not used. Important statuses are `400` invalid input, `403`
  disallowed RPC method or sanctioned wallet, `413` oversized body, `428`
  stale/missing Terms version, `429` rate limited (`retry-after` header),
  `451` geo/issuer restriction, `503` upstream RPC/screening unavailable.
- Geo rules are enforced inside every API route because `proxy.ts` deliberately
  skips `/api`. `sendTransaction` relay requests also sanctions-screen the
  transaction fee payer before forwarding.
- Screens that render CoinGecko-sourced prices, liquidity, charts, wallet PnL,
  or token safety data must show **“Data by CoinGecko API”**. Premium/discount
  and other derived values are Cantle-computed and must be labelled as such.

## Route summary

| Method | Path                              | Purpose                                             |
| ------ | --------------------------------- | --------------------------------------------------- |
| GET    | `/api/m/config`                   | Mobile startup config and feature flags             |
| POST   | `/api/rpc`                        | Allowlisted Solana JSON-RPC relay                   |
| GET    | `/api/tx/status`                  | Blockhash-window transaction confirmation           |
| GET    | `/api/cg/stocks`                  | CoinGecko-backed tokenized-stock list               |
| GET    | `/api/cg/stocks/{ticker}`         | CoinGecko-backed stock detail                       |
| GET    | `/api/cg/ohlcv`                   | Pool OHLCV candles                                  |
| GET    | `/api/cg/reference-chart`         | Reference asset market chart                        |
| GET    | `/api/cg/prices`                  | Batch token prices for alerts                       |
| GET    | `/api/cg/wallet/{address}`        | Solana wallet balances and PnL                      |
| GET    | `/api/markets`                    | Lending markets                                     |
| GET    | `/api/positions`                  | Lending positions for a wallet                      |
| POST   | `/api/lend/build`                 | Build an unsigned lend/borrow/repay/withdraw action |
| GET    | `/api/swap/quote`                 | Swap quote                                          |
| POST   | `/api/swap/build`                 | Build an unsigned or managed swap execution         |
| POST   | `/api/swap/execute`               | Execute a signed managed Swap V2 order              |

---

## Startup configuration

### `GET /api/m/config`

Read once at app start, and again after a version-upgrade prompt. It exposes
only public configuration and booleans — never the RPC URL or a key.

```bash
curl -sS https://cantlefinance.xyz/api/m/config
```

Example response:

```json
{
  "apiVersion": 1,
  "cluster": "mainnet-beta",
  "commitment": "confirmed",
  "minAppVersion": "1.0.0",
  "termsVersion": "2026-12-01",
  "fees": {
    "enabled": true,
    "borrowFeeBps": 10,
    "swapFeeBps": 20
  },
  "features": {
    "markets": true,
    "portfolio": true,
    "trade": true,
    "lending": true,
    "alerts": true,
    "coingecko": true,
    "rfqSwaps": true,
    "staking": false
  },
  "serverTime": "2026-12-11T13:00:00.000Z"
}
```

When `fees.enabled` is `false`, both fee bps are `0` and no Cantle fee line is
shown. When it is true, the bps values are display configuration only; the
transaction preview remains authoritative.

---

## Solana RPC relay

### `POST /api/rpc`

A server-side JSON-RPC relay for mobile. The device never sees
`SOLANA_RPC_URL`. The body cap is 32 KiB; batches are limited to 10 requests.
Only positional-array `params` are accepted. Notifications without an `id` are
rejected because the relay returns upstream responses by id.

Allowed methods:

- `getBalance`
- `getTokenAccountsByOwner`
- `getLatestBlockhash`
- `getSignatureStatuses`
- `getAccountInfo`
- `getMultipleAccounts`
- `sendTransaction`
- `simulateTransaction`
- `getSignaturesForAddress`

Additional validation:

- Addresses and signatures must be base58 text that decodes to exactly 32 or
  64 bytes respectively.
- `getSignatureStatuses` accepts at most 32 signatures.
- `getMultipleAccounts` accepts at most 100 accounts.
- Config objects are strict: unknown keys, wrong commitment/encoding types, and
  malformed pagination values are rejected locally. Account-data `dataSlice`
  reads are capped at 16 KiB and cannot be combined with `jsonParsed`.
  `simulateTransaction` supports the documented `accounts` post-state object
  (at most 64 addresses) and rejects the conflicting
  `sigVerify:true` + `replaceRecentBlockhash:true` pair.
- Wire transactions must decode and deserialize within Solana's 1,232-byte
  transaction packet limit. `binary` is accepted only as the deprecated
  base58-compatible alias; use explicit `base64` for new clients.
- `sendTransaction` with a `maxRetries` config is rejected. Leaving it absent
  lets the RPC node rebroadcast until the blockhash expires, matching Cantle's
  confirmation rules.
- JSON-RPC's default transaction encoding is base58. Prefer explicit base64:

```json
{ "encoding": "base64", "skipPreflight": false }
```

- `sendTransaction` and `simulateTransaction` use a stricter rate bucket than
  read methods.
- For `sendTransaction`, the transaction's fee payer is sanctions-screened
  before the signed bytes are forwarded. The server does not alter, sign, or
  re-sign the bytes.
- Non-200 upstream responses collapse to `rpc_unavailable`; upstream relay
  responses are capped at 4 MiB. HTTP-200 JSON-RPC errors pass through after
  server-side secret redaction.

Latest blockhash example:

```bash
curl -sS -X POST https://cantlefinance.xyz/api/rpc \
  -H 'content-type: application/json' \
  --data '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "getLatestBlockhash",
    "params": [{ "commitment": "confirmed" }]
  }'
```

Example response:

```json
{
  "id": 1,
  "jsonrpc": "2.0",
  "result": {
    "context": { "slot": 480213028 },
    "value": {
      "blockhash": "2tMTz8tzQrH4v9sKvXnwfNh1jYFBxVHccayoQkFQjGSr",
      "lastValidBlockHeight": 458220778
    }
  }
}
```

Batch read example:

```bash
curl -sS -X POST https://cantlefinance.xyz/api/rpc \
  -H 'content-type: application/json' \
  --data '[
    {
      "jsonrpc": "2.0",
      "id": "balance",
      "method": "getBalance",
      "params": ["54MJ9TPtt58CVK7Vehhc9UFpkmJb9Ua9DAkztWnC8zFf"]
    },
    {
      "jsonrpc": "2.0",
      "id": "mint",
      "method": "getMultipleAccounts",
      "params": [
        ["EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"],
        { "encoding": "base64" }
      ]
    }
  ]'
```

Signed transaction broadcast shape (the `<base64-signed-transaction>` bytes
must come from the user's wallet; do not use this curl example with an unsigned
transaction):

```bash
curl -sS -X POST https://cantlefinance.xyz/api/rpc \
  -H 'content-type: application/json' \
  --data '{
    "jsonrpc": "2.0",
    "id": "send",
    "method": "sendTransaction",
    "params": [
      "<base64-signed-transaction>",
      { "encoding": "base64", "skipPreflight": false }
    ]
  }'
```

Disallowed methods return HTTP 403:

```bash
curl -i -X POST https://cantlefinance.xyz/api/rpc \
  -H 'content-type: application/json' \
  --data '{"jsonrpc":"2.0","id":1,"method":"getBlockHeight","params":[]}'
```

```json
{
  "error": "invalid_request",
  "message": "The request was not valid."
}
```

### `GET /api/tx/status`

Poll this after a broadcast transaction. `lastValidBlockHeight` comes from the
`txs[]` entry returned by the build route. The response is deliberately a
blockhash-window verdict, not bare signature confirmation:

| `status`    | Meaning                                                                 |
| ----------- | ----------------------------------------------------------------------- |
| `pending`   | Not confirmed/finalized yet, and the blockhash window is still open      |
| `confirmed` | The signature status is confirmed or finalized                           |
| `failed`    | The chain status carries an execution error                              |
| `expired`   | No confirmed/finalized status after `lastValidBlockHeight` has passed    |

```bash
curl -sS 'https://cantlefinance.xyz/api/tx/status?sig=2AXDGYSE4f2sz7tvMMzyHvUfcoJmxudvdhBcmiUSo6ijwfYmfZYsKRxboQMPh3R4kUhXRVdtSXFXMheka4Rc4P2&lastValidBlockHeight=458220778'
```

Example response:

```json
{
  "signature": "2AXDGYSE4f2sz7tvMMzyHvUfcoJmxudvdhBcmiUSo6ijwfYmfZYsKRxboQMPh3R4kUhXRVdtSXFXMheka4Rc4P2",
  "status": "expired",
  "confirmationStatus": null,
  "slot": null,
  "blockHeight": "458221401",
  "lastValidBlockHeight": 458220778,
  "error": null
}
```

`slot` and `blockHeight` are decimal strings because chain heights grow beyond
32 bits. `error` is a short stringified chain error when `status` is `failed`.
Keep polling while the status is `pending`; treat `expired` as safe to rebuild
and retry, and send the user to an explorer for `failed` or wallet-reported
uncertainty.

---

## CoinGecko-backed market data

These routes are server-cached. Their exact `Cache-Control` max-age varies by
endpoint; mobile should still use normal pull-to-refresh and React Query cache
times rather than hardcoding freshness.

### `GET /api/cg/stocks`

Tokenized-stock list for the Markets tab. `referencePrice` is the underlying
real asset price from CoinGecko's RWA data. `premiumBps` is Cantle-computed
from token price versus reference price and must be labelled that way.

```bash
curl -sS https://cantlefinance.xyz/api/cg/stocks
```

Example response shape (one row shown):

```json
{
  "assets": [
    {
      "ticker": "NVDA",
      "name": "NVIDIA",
      "kind": "stock",
      "logo": "/logos/nvda.png",
      "rwaId": "nvidia",
      "referencePrice": 182.44,
      "referencePriceAt": "2026-12-11T13:00:00.000Z",
      "referenceChange24hPct": 1.21,
      "premiumBps": 35,
      "variants": [
        {
          "issuer": "xstocks",
          "mint": "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
          "symbol": "NVDAx",
          "price": 183.08,
          "change24h": 1.44,
          "liquidityUsd": 2290000,
          "premiumBps": 35,
          "lastTradeTimestampMs": 1791782400000,
          "status": "verified",
          "executable": true
        }
      ]
    }
  ],
  "unmatchedTickers": [],
  "updatedAt": "2026-12-11T13:00:00.000Z"
}
```

### `GET /api/cg/stocks/{ticker}`

Detail for one real asset ticker. Each executable Solana variant can include
top pools, token safety facts, and a top-holder summary.

```bash
curl -sS https://cantlefinance.xyz/api/cg/stocks/NVDA
```

Example response shape (most nested rows omitted):

```json
{
  "ticker": "NVDA",
  "name": "NVIDIA",
  "kind": "stock",
  "logo": "/logos/nvda.png",
  "rwaId": "nvidia",
  "referencePrice": 182.44,
  "referencePriceAt": "2026-12-11T13:00:00.000Z",
  "referenceChange24hPct": 1.21,
  "premiumBps": 35,
  "variants": [
    {
      "issuer": "xstocks",
      "mint": "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
      "symbol": "NVDAx",
      "price": 183.08,
      "change24h": 1.44,
      "liquidityUsd": 2290000,
      "premiumBps": 35,
      "lastTradeTimestampMs": 1791782400000,
      "status": "verified",
      "executable": true,
      "coingeckoTokenId": null,
      "topPools": [
        {
          "address": "49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6",
          "name": "NVDAx / USDC",
          "dex": "raydium",
          "baseTokenAddress": "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
          "quoteTokenAddress": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
          "priceUsd": 183.08,
          "reserveUsd": 2290000,
          "volume24hUsd": 3380000,
          "change24hPct": 1.44,
          "createdAt": "2026-05-01T00:00:00.000Z"
        }
      ],
      "tokenInfo": {
        "name": "NVIDIA xStock",
        "symbol": "NVDAx",
        "imageUrl": null,
        "coingeckoCoinId": null,
        "gtScore": 79.2,
        "gtVerified": false,
        "holdersCount": 238600,
        "top10HoldersPct": 58.45,
        "holdersUpdatedAt": "2026-12-11T13:00:00.000Z",
        "mintAuthority": "enabled",
        "freezeAuthority": "enabled",
        "isHoneypot": null
      },
      "topHolders": {
        "top10Pct": 58.45,
        "lastUpdatedAt": "2026-12-11T13:00:00.000Z",
        "holders": []
      }
    }
  ],
  "degraded": [],
  "updatedAt": "2026-12-11T13:00:00.000Z"
}
```

Unknown tickers return 404 `not_found`.

### `GET /api/cg/ohlcv?pool=&tf=&limit=`

Pool candles for the asset chart. `tf` is `minute`, `hour`, `day`, or `second`;
`limit` is 1–1000 and defaults to 100. Discover the pool from the asset detail
response rather than hardcoding pools in the APK.

```bash
curl -sS 'https://cantlefinance.xyz/api/cg/ohlcv?pool=49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6&tf=hour&limit=24'
```

Example response shape:

```json
{
  "pool": "49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6",
  "timeframe": "hour",
  "limit": 24,
  "candles": [
    {
      "timestampMs": 1791782400000,
      "open": 181.2,
      "high": 184.1,
      "low": 180.8,
      "close": 183.08,
      "volume": 128400.5
    }
  ],
  "meta": {
    "base": {
      "name": "NVIDIA xStock",
      "symbol": "NVDAx",
      "coingeckoCoinId": null,
      "address": "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh"
    },
    "quote": {
      "name": "USD Coin",
      "symbol": "USDC",
      "coingeckoCoinId": "usd-coin",
      "address": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
    }
  },
  "updatedAt": "2026-12-11T13:00:00.000Z"
}
```

### `GET /api/cg/reference-chart?ticker=&days=`

Reference real-asset market chart, separate from token pool OHLCV. `days` is
`max` or an integer from 1 to 3650; it defaults to `30`.

```bash
curl -sS 'https://cantlefinance.xyz/api/cg/reference-chart?ticker=NVDA&days=30'
```

Example response shape:

```json
{
  "ticker": "NVDA",
  "rwaId": "nvidia",
  "days": "30",
  "points": [
    {
      "timestampMs": 1791782400000,
      "price": 182.44,
      "marketCap": 4430000000,
      "volume": 21000000
    }
  ],
  "updatedAt": "2026-12-11T13:00:00.000Z"
}
```

### `GET /api/cg/prices?mints=`

Batch token prices for alerts. Supply 1–30 comma-separated Solana mints.

```bash
curl -sS 'https://cantlefinance.xyz/api/cg/prices?mints=Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh,XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB'
```

Example response shape:

```json
{
  "prices": {
    "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh": {
      "mint": "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
      "price": 183.08,
      "change24h": 1.44,
      "liquidityUsd": 2290000,
      "volume24hUsd": 3380000,
      "marketCapUsd": 123800000,
      "lastTradeTimestampMs": 1791782400000
    }
  },
  "missingMints": [],
  "updatedAt": "2026-12-11T13:00:00.000Z"
}
```

Alert evaluation is client-side in the hackathon app: compare the current
`price` or the Cantle-computed premium against the user's stored threshold,
then fire a local notification.

### `GET /api/cg/wallet/{address}`

Solana wallet holdings and PnL for the Portfolio tab. Balances are CoinGecko's
top holdings view and may be truncated; use `/api/rpc` for exact token-account
state when building a transaction.

```bash
curl -sS https://cantlefinance.xyz/api/cg/wallet/54MJ9TPtt58CVK7Vehhc9UFpkmJb9Ua9DAkztWnC8zFf
```

Example response shape (one holding and one PnL row shown):

```json
{
  "address": "54MJ9TPtt58CVK7Vehhc9UFpkmJb9Ua9DAkztWnC8zFf",
  "network": "solana",
  "totalValueUsd": 12840.55,
  "totalHoldings": 1,
  "balancesLastUpdatedAt": "2026-12-11T13:00:00.000Z",
  "balancesTruncated": false,
  "balances": [
    {
      "mint": "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
      "tokenType": "token",
      "name": "NVIDIA xStock",
      "symbol": "NVDAx",
      "decimals": 8,
      "coingeckoCoinId": null,
      "imageUrl": null,
      "balanceRaw": "100000000",
      "balance": "1",
      "priceUsd": 183.08,
      "valueUsd": 183.08,
      "change24hPct": 1.44,
      "liquidityUsd": 2290000
    }
  ],
  "pnl": {
    "totalRealizedPnlUsd": 10.2,
    "totalUnrealizedPnlUsd": 4.5,
    "totalTokens": 1,
    "truncated": false,
    "tokens": [
      {
        "mint": "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
        "name": "NVIDIA xStock",
        "symbol": "NVDAx",
        "decimals": 8,
        "imageUrl": null,
        "realizedPnlUsd": 0,
        "unrealizedPnlUsd": 4.5,
        "averageBuyPriceUsd": 178.58,
        "averageSellPriceUsd": null,
        "totalBuyCount": 1,
        "totalSellCount": 0,
        "totalBuyTokenAmount": 1,
        "totalSellTokenAmount": 0,
        "totalBuyUsd": 178.58,
        "totalSellUsd": 0
      }
    ]
  },
  "updatedAt": "2026-12-11T13:00:00.000Z"
}
```

---

## Lending data and builds

### `GET /api/markets`

Rows for every lending market, or one market with
`?market=kamino-main`, `?market=kamino-xstocks`, or `?market=jupiter-lend`.
APY values are already normalized across venues by the server.

```bash
curl -sS 'https://cantlefinance.xyz/api/markets?market=kamino-main'
```

Example response shape (one row shown):

```json
{
  "markets": [
    {
      "id": "kamino-main:D6q6wuQSrifJKZYpR1M8R4YawnLDtDsMmWM1NbBmgJ59",
      "marketId": "kamino-main",
      "venue": "kamino",
      "venueLabel": "Kamino",
      "kind": "kamino-reserve",
      "ref": "D6q6wuQSrifJKZYpR1M8R4YawnLDtDsMmWM1NbBmgJ59",
      "group": "stables",
      "token": {
        "symbol": "USDC",
        "name": "USD Coin",
        "mint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
        "decimals": 6,
        "tokenProgram": "token",
        "logo": "/logos/usdc.png"
      },
      "debtToken": {
        "symbol": "USDC",
        "name": "USD Coin",
        "mint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
        "decimals": 6,
        "tokenProgram": "token",
        "logo": "/logos/usdc.png"
      },
      "isXStock": false,
      "kaminoOnly": false,
      "priceScaled": "1000000000000000",
      "liquidationPriceScaled": "1000000000000000",
      "priceValid": true,
      "debtPriceScaled": null,
      "totalDepositsAtomic": "1000000000000",
      "totalBorrowsAtomic": "400000000000",
      "depositsUsd": 1000000,
      "borrowsUsd": 400000,
      "maxLtvBps": "8000",
      "liquidationThresholdBps": "8500",
      "borrowFactorBps": "10000",
      "depositApy": 0.041,
      "borrowApy": 0.073,
      "canDeposit": true,
      "canBorrow": true,
      "depositCapRemainingAtomic": null,
      "borrowCapRemainingAtomic": null,
      "availableLiquidityAtomic": "600000000000",
      "minimumBorrowAtomic": null,
      "cantleBorrowFeeBps": 10,
      "venueBorrowFeeBps": 0
    }
  ],
  "degraded": [],
  "xstockRestricted": false,
  "fees": { "swapFeeBps": 20 },
  "updatedAt": "2026-12-11T13:00:00.000Z"
}
```

Scaled integer fields use the server's fixed scaling; treat them as opaque
decimal strings unless the mobile app has ported the same decimal helpers.

### `GET /api/positions?owner=&jnft=`

Positions for a wallet across venues. `jnft` is an optional comma-separated
list of Jupiter position hints in `vaultId:nftId` form (maximum four pairs).

```bash
curl -sS 'https://cantlefinance.xyz/api/positions?owner=54MJ9TPtt58CVK7Vehhc9UFpkmJb9Ua9DAkztWnC8zFf'
```

Example response shape:

```json
{
  "positions": [
    {
      "id": "kamino-main:7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU",
      "marketId": "kamino-main",
      "venue": "kamino",
      "venueLabel": "Kamino",
      "handle": "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU",
      "deposits": [
        {
          "assetId": "kamino-main:D6q6wuQSrifJKZYpR1M8R4YawnLDtDsMmWM1NbBmgJ59",
          "registered": true,
          "token": {
            "symbol": "USDC",
            "name": "USD Coin",
            "mint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
            "decimals": 6,
            "tokenProgram": "token",
            "logo": "/logos/usdc.png"
          },
          "amountAtomic": "1000000",
          "priceScaled": "1000000000000000",
          "liquidationPriceScaled": "1000000000000000",
          "priceValid": true,
          "weightBps": "8000",
          "maxLtvBps": "8000"
        }
      ],
      "borrows": [],
      "healthFactorBps": null,
      "hasUnregisteredLegs": false,
      "netValueUsd": 1,
      "restricted": false
    }
  ],
  "degraded": [],
  "jupiterNftIds": {}
}
```

### `POST /api/lend/build`

Build one unsigned deposit, withdraw, borrow, repay, or an allowed pair
(`deposit → borrow`, `repay → withdraw`) on the venue the user explicitly
picked. Terms, geo, sanctions, market registry, price freshness, size,
priority fee, and simulation checks run server-side.

```bash
curl -sS -X POST https://cantlefinance.xyz/api/lend/build \
  -H 'content-type: application/json' \
  --data '{
    "owner": "54MJ9TPtt58CVK7Vehhc9UFpkmJb9Ua9DAkztWnC8zFf",
    "marketId": "kamino-main",
    "primary": {
      "action": "deposit",
      "assetId": "kamino-main:D6q6wuQSrifJKZYpR1M8R4YawnLDtDsMmWM1NbBmgJ59",
      "amountAtomic": "1000000",
      "max": false
    },
    "termsVersion": "2026-12-01"
  }'
```

Example response shape:

```json
{
  "txs": [
    {
      "transaction": "<base64-v0-transaction>",
      "blockhash": "2tMTz8tzQrH4v9sKvXnwfNh1jYFBxVHccayoQkFQjGSr",
      "lastValidBlockHeight": 458220778,
      "protocol": "kamino",
      "label": "lending"
    }
  ],
  "preview": {
    "lines": [
      {
        "kind": "priority",
        "label": "Priority fee",
        "amountAtomic": "5000",
        "mint": null,
        "decimals": 9,
        "bps": null
      }
    ],
    "healthBeforeBps": null,
    "healthAfterBps": null,
    "liquidationPriceAfterScaled": null,
    "liquidationPriceAssetId": null,
    "borrowApyBefore": null,
    "borrowApyAfter": null,
    "netReceivedAtomic": null,
    "simulation": {
      "ok": true,
      "unitsConsumed": 128344,
      "error": null,
      "complete": true
    },
    "txBytes": [1040]
  }
}
```

Mobile flow: sign every `txs[]` entry in order with MWA, broadcast each signed
transaction either through the wallet or `POST /api/rpc`, then poll
`/api/tx/status` with that entry's `lastValidBlockHeight`.

---

## Swaps

### `GET /api/swap/quote?input=&output=&amount=&slippageBps=`

Display quote for exact input/output mints. Amounts are atomic decimal strings.
This example quotes 0.1 SOL to USDC at 50 bps slippage.

```bash
curl -sS 'https://cantlefinance.xyz/api/swap/quote?input=So11111111111111111111111111111111111111112&output=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&amount=100000000&slippageBps=50'
```

Example response shape:

```json
{
  "inputMint": "So11111111111111111111111111111111111111112",
  "outputMint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "inAmountAtomic": "100000000",
  "outAmountAtomic": "5738000",
  "minOutAtomic": "5709310",
  "priceImpactPct": 0,
  "routeLabel": "Archer",
  "platformFee": null,
  "venueFee": null,
  "swapUsdValue": 5.73664229713052,
  "contextSlot": 480213028
}
```

### `POST /api/swap/build`

Build the execution envelope after the user reviews the quote. The same input
validation, terms, issuer policy, sanctions screening, fee, priority-fee, and
simulation rules as web apply.

```bash
curl -sS -X POST https://cantlefinance.xyz/api/swap/build \
  -H 'content-type: application/json' \
  --data '{
    "owner": "54MJ9TPtt58CVK7Vehhc9UFpkmJb9Ua9DAkztWnC8zFf",
    "inputMint": "So11111111111111111111111111111111111111112",
    "outputMint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    "amountAtomic": "100000000",
    "slippageBps": 50,
    "termsVersion": "2026-12-01"
  }'
```

There are two execution envelopes. Pool/Metis-style execution is broadcast by
the wallet or through the RPC relay:

```json
{
  "execution": {
    "kind": "broadcast",
    "txs": [
      {
        "transaction": "<base64-v0-transaction>",
        "blockhash": "2tMTz8tzQrH4v9sKvXnwfNh1jYFBxVHccayoQkFQjGSr",
        "lastValidBlockHeight": 458220778,
        "protocol": "jupiter"
      }
    ]
  },
  "preview": {
    "inputMint": "So11111111111111111111111111111111111111112",
    "outputMint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    "inAmountAtomic": "100000000",
    "outAmountAtomic": "5738000",
    "minOutAtomic": "5709310",
    "priceImpactPct": 0,
    "routeLabel": "Archer",
    "platformFee": null,
    "venueFee": null,
    "swapUsdValue": 5.73664229713052,
    "contextSlot": 480213028,
    "lines": [],
    "simulation": {
      "ok": true,
      "unitsConsumed": 180000,
      "error": null,
      "complete": true
    },
    "txBytes": [1104]
  }
}
```

Managed RFQ execution must **not** be broadcast through `/api/rpc`. Sign the
returned order transaction with MWA and return it to `/api/swap/execute` with
the server-issued `requestId` and `proof`:

```json
{
  "execution": {
    "kind": "managed",
    "order": {
      "transaction": "<base64-v0-transaction>",
      "requestId": "<jupiter-request-id>",
      "expireAt": "2026-12-11T13:01:00.000Z",
      "lastValidBlockHeight": 458220778,
      "proof": "<server-proof>"
    }
  },
  "preview": {
    "simulation": {
      "ok": true,
      "unitsConsumed": null,
      "error": null,
      "complete": false
    }
  }
}
```

`simulation.complete:false` on a managed order means Jupiter cannot simulate
the order until the market maker co-signs during execution; it is not a fake
success.

### `POST /api/swap/execute`

Managed RFQ orders only. The signed transaction is the user-signed version of
`execution.order.transaction`; `requestId` and `proof` must be copied exactly
from the build response.

```bash
curl -sS -X POST https://cantlefinance.xyz/api/swap/execute \
  -H 'content-type: application/json' \
  --data '{
    "owner": "54MJ9TPtt58CVK7Vehhc9UFpkmJb9Ua9DAkztWnC8zFf",
    "inputMint": "So11111111111111111111111111111111111111112",
    "outputMint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    "signedTransaction": "<base64-user-signed-order>",
    "requestId": "<jupiter-request-id>",
    "proof": "<server-proof>",
    "termsVersion": "2026-12-01"
  }'
```

Example response:

```json
{
  "status": "Success",
  "signature": "2AXDGYSE4f2sz7tvMMzyHvUfcoJmxudvdhBcmiUSo6ijwfYmfZYsKRxboQMPh3R4kUhXRVdtSXFXMheka4Rc4P2",
  "slot": "480213100",
  "error": null,
  "code": 0,
  "totalInputAmount": "100000000",
  "inputAmountResult": "100000000",
  "outputAmountResult": "14250000",
  "totalOutputAmount": "14250000"
}
```

For managed execution, Jupiter manages landing. For every broadcast execution,
use `/api/tx/status` and its blockhash-window verdict.

---

## Recommended mobile flows

### Startup

1. `GET /api/m/config`.
2. Compare `minAppVersion` with the installed app version.
3. Gate transaction entry until the user accepts `termsVersion` and the stock
   issuer eligibility/redemption disclosure.
4. Use feature flags to hide unavailable surfaces rather than hardcoding env
   state in the APK.

### Markets and asset detail

1. `GET /api/cg/stocks` for the list.
2. `GET /api/cg/stocks/{ticker}` for detail, safety facts, issuer variants,
   and `topPools`.
3. Use the selected pool with `GET /api/cg/ohlcv` and the underlying asset
   with `GET /api/cg/reference-chart`.
4. Show CoinGecko attribution. Label premium/discount as Cantle-computed.

### Trade

1. Quote with `GET /api/swap/quote`.
2. Build with `POST /api/swap/build` after Terms acceptance.
3. Show every preview fee line before the wallet prompt.
4. `broadcast`: sign with MWA and send through MWA or `/api/rpc`; confirm with
   `/api/tx/status`.
5. `managed`: sign with MWA and return the signed order to `/api/swap/execute`;
   never relay it yourself.

### Earn / lending

1. `GET /api/markets` for rows and exact `assetId` values.
2. `GET /api/positions` for existing positions.
3. Build with `POST /api/lend/build`, sign in order, broadcast, and confirm
   with `/api/tx/status`.

### Portfolio and alerts

1. Portfolio value and PnL: `GET /api/cg/wallet/{address}`.
2. Exact account data needed for transaction construction: `/api/rpc`.
3. Alert polling: `GET /api/cg/prices?mints=` with at most 30 mints per batch.
