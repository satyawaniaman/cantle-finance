# Cantle Roadmap

Future specs after `seeker-foundation` (spec 0), in rough order. Day ranges are
targets against the 2-week plan; specs 3 and 4 overlap on days 12–13.

## 0. seeker-foundation

Days: 1. Depends on: none.

Day-1 foundation: AI context (steering, skills, `AGENTS.md`, this roadmap,
integration docs), pinned dependencies, quality tooling, a typed env module,
PostHog analytics, CI, Aeras-ported modules, and the Kamino/Jupiter SDK
compatibility spike. Ships no product UI beyond a dev-only `/spike` page.

## 1. seeker-read-layer-compare

Days: 1–5. Depends on: 0.

Server read routes for Kamino reserve metrics and Jupiter Lend vaults,
normalized into a shared `BorrowTerms` shape so both protocols display on the
same APY basis. Adds the ticker picker and the comparison table (built on the
ported `borrow-table`/`sort` modules), plus read-only wallet balances so a
user can see what they hold before picking a protocol.

## 2. seeker-execution

Days: 6–10. Depends on: 0, 1.

Server build routes for Kamino and Jupiter Lend, promoted from the compat
spike's builders. Adds the borrow form (limit math from `lib/borrow/limit.ts`),
wires the form into the Signing_Path (`lib/privy/sign.ts`), emits the funnel
events (`tx_build_started` through `tx_confirmed`/`tx_failed`), and adds a
first-position rent preflight so a new obligation/position doesn't fail on
insufficient SOL for rent.

## 3. seeker-positions-health

Days: 11–13. Depends on: 2.

Obligation discovery for Kamino and position-NFT discovery for Jupiter Lend,
a live health-factor calculation from current on-chain params, position
cards in the UI, and repay/withdraw actions that link out to the originating
protocol (Cantle doesn't build repay/withdraw txs itself in this phase).

## 4. seeker-referrals-revenue

Days: 12–14. Depends on: 2.

Kamino referrer initialization (`ReferrerTokenState` per reserve) and fee
tracking, a revenue dashboard built on the PostHog `BorrowRevenueProps`
already captured on borrow events, and a follow-up on Jupiter Lend referral
support (open as of the foundation spike; revisit once Jupiter's team
responds).

## 5. seeker-alerts

Days: after beta. Depends on: 3.

Health-factor alerts (email and/or push) with scheduled checks against live
obligation/position state, so a user is warned before a liquidation rather
than discovering it after.

## 6. seeker-mobile

Days: after beta. Depends on: 1–3.

Mobile wallet adapter and/or Solana Seeker device support, bringing the read,
compare, execution, and position-tracking flows already built to mobile.
