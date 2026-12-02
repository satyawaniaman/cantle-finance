---
inclusion: always
---

# One app, one host

Cantle is one Next.js app at the repository root on one host: the apex
`cantlefinance.xyz`. There is no separate marketing site, app host, or
waitlist host. This replaces the retired `marketing-app-split.md` (decided by
the user on 2026-10-29).

## No user-owned paths

The user gave agents full autonomy over the app. Any file in the repository
may be created, edited, renamed, deleted, formatted, and staged, including
`app/layout.tsx`, `app/globals.css`, `proxy.ts`, `package.json`, the
favicon/icon/OG files, and `public/brand/**`. The hard limits that remain are
the safety rules below and in `solana-tx-rules.md`, not file ownership.

Brand files in `public/brand/` use kebab-case names with no spaces. Delete a
brand file only after checking nothing references it.

## Hostname routing (`proxy.ts`)

- `www.cantlefinance.xyz`, `app.cantlefinance.xyz`, and
  `waitlist.cantlefinance.xyz` 308-redirect to `https://cantlefinance.xyz`,
  keeping the path and query string.
- Every other host (the apex, localhost, `*.vercel.app` previews) passes
  through. There is no hostname override env var:
  `NEXT_PUBLIC_APP_HOSTNAME` and `NEXT_PUBLIC_WAITLIST_HOSTNAME` are retired.
- Never route by a path prefix like `/app`.
- The `matcher` must always exclude `/ingest` (the PostHog proxy) and `/api`.
  Because `/api` skips the proxy, every API route that builds a transaction
  re-checks geo itself (see "Compliance").

## Routes

- `/` is the Dashboard. There is no marketing landing page.
- Top nav, in this order: Dashboard (`/`), Swap, $CANTLE, then a Resources
  menu with Security, Docs (on-site `/docs`), Blog, Whitepaper and About
  (`design.md` "Layout").
- `/pools`, `/rewards` and `/docs/rewards` are fast-follow; until they ship
  they 307 to `/` (or `/docs`) from `next.config.ts`.
- Content routes live in the same app shell and theme: `/docs`, `/blog`,
  `/whitepaper`, `/about`, `/terms`, `/privacy`, `/risk`, `/cookies`.
- One root layout and one dark theme (see `design.md`). Route groups may be
  used to organise files, never to switch theme or host.
- `(dev)/spike` stays dev-only: it 404s when
  `NEXT_PUBLIC_APP_ENV=production`.
- The waitlist UI (`app/(waitlist)/**`, `components/waitlist/**`) and its API
  routes are retired at launch. `lib/waitlist/` points and leaderboard logic
  may be reused for Rewards.

## Compliance

- **Geo-block.** `proxy.ts` reads Vercel's `x-vercel-ip-country` (and
  `x-vercel-ip-country-region` for regions) from one shared constant list:
  - Full block (the whole app, a restricted page with HTTP 451): CU, IR, KP,
    SY, RU, BY, and the occupied Ukrainian regions Crimea (UA-43),
    Sevastopol (UA-40), Donetsk (UA-14), and Luhansk (UA-09).
  - Tokenized-stock issuer geography is disclosure-only at launch. There is
    no country or issuer block for secondary-market stock swaps or lending;
    issuer eligibility and redemption remain the user's responsibility as
    disclosed in the terms and stock UI. `lib/compliance/issuer-policy.ts`
    keeps configurable matcher machinery with empty launch rule sets.
  - A missing header (localhost, tests) is treated as allowed.
  - `lib/compliance/geo.ts` is the one shared constant list. The proxy and
    every API route read the policy from it; never copy the lists.
- **Terms gate.** Before the first transaction, the user accepts the ToS and
  acknowledges the stock-issuer eligibility/redemption disclosures. The
  acceptance is stored in `localStorage` with the ToS version; a new version
  asks again. No transaction is built until it is accepted.
- **Sanctions screening** runs server-side before any transaction is built
  (rule in `solana-tx-rules.md`).
- **Disclosures.** Every transaction preview lists each fee as its own line.
  Token, staking, and buyback pages carry a "not investment advice, no
  promise of returns" disclosure.
- `components/marketing/company.ts` holds a mock legal entity. Keep it
  marked TODO for the user; never invent a real entity, address, or
  registration number.

## Data

- Postgres is Neon via `@neondatabase/serverless` (`DATABASE_URL`).
- Never put an email, or anything derived from one, in a PostHog event, a
  log line, or an error response. Wallet addresses are not PII here.
- Agents never run a migration or write rows: `DATABASE_URL` may point at
  production. Migration scripts (`scripts/migrate-*.mts`) may be written and
  typechecked; the user runs them.
- Agents never send email.
- Points come only from confirmed transactions verified server-side (see
  `product.md`). Never trust a client-supplied amount.

## Superseded specs

The ownership grants and hostname rules in
`.kiro/specs/cantle-marketing-app-split/`, `.kiro/specs/cantle-marketing-site/`
and `.kiro/specs/cantle-waitlist-site/` are superseded by this document.
Their code stays in the tree as the starting point; where a spec and this
document disagree, this document wins.
