---
inclusion: always
---

# Product: Cantle

Domain: `cantlefinance.xyz`. "Cantle" replaced the working name "Seeker"; the
`seeker/` app folder and `seeker-*` spec IDs keep their original names.

Cantle is a web-first Solana app for an xStock holder who wants USDC liquidity
without selling. The user picks a tokenized stock (an "xStock") they hold,
compares live borrow terms across protocols, and borrows USDC against it on
the protocol they choose.

## Comparison scope

For a chosen xStock, Cantle compares, per protocol:

- Max LTV
- Borrow APY
- Liquidation threshold
- Available liquidity

Rate basis must be comparable across protocols before display — see
`solana-tx-rules.md` for the normalization rule (Jupiter nominal bps →
`Math.expm1`, Kamino `borrowApy` used as-is).

## Core rules

- **No auto move or refinance.** Cantle never moves or refinances a position
  across protocols automatically. It is a comparison layer only.
- **User picks the protocol.** Every transaction is built for the protocol
  the user explicitly picked on screen. Never silently route to "the better
  rate."

## Non-goals (this phase)

- No automatic cross-protocol move/refinance (see above — this is permanent,
  not just deferred).
- No mobile app at launch (web-first only; mobile is a later roadmap spec).
- No perps, EVM venues, looping/strategies, alerts, or terminal/news. These
  are out of scope for the foundation and most are out of scope entirely for
  Cantle's current roadmap.

## 2-week plan

| Days | Focus |
|---|---|
| 1–5 | Read layer: live reserve/vault data, normalized borrow terms, comparison UI |
| 6–10 | Execution: build + sign + send a USDC borrow on the chosen protocol |
| 11–14 | Position tracking, health factor, polish, beta |

See `docs/roadmap.md` for the full spec breakdown.

## Launch Tickers

10 xStocks at launch. Four are on both protocols; six are Kamino only.

| Ticker | Kamino | Jupiter Lend |
|---|---|---|
| TSLAx | yes | yes |
| SPYx | yes | yes |
| QQQx | yes | yes |
| NVDAx | yes | yes |
| AAPLx | yes | — |
| GOOGLx | yes | — |
| METAx | yes | — |
| MSTRx | yes | — |
| HOODx | yes | — |
| CRCLx | yes | — |

**"Kamino only" tag rule:** in the UI, show a "Kamino only" tag on any ticker
whose `protocols` array (in `lib/jupiter/xstocks.ts`) does not include
`"jupiter"`. Don't hardcode the list twice — derive the tag from the
registry's `protocols` field (see `isKaminoOnly`).
