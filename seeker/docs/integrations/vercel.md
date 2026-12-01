# Vercel integration

## Project settings

- **Root Directory: `seeker`.** The git root is the workspace root (`rwa-borrowing-solana/`), but Vercel's Project Root Directory must be set to `seeker` so it reads `seeker/vercel.json` and `seeker/bun.lock` from there, and runs the build inside `seeker/` (Req 9.4).
- **Framework preset:** Next.js.
- **Install command:** bun, matching `seeker/bun.lock`. Use `bun install --frozen-lockfile` (the same install command CI uses) so Preview/Production installs are reproducible.
- **Ignored Build Step (optional):** since the Root Directory is `seeker`, consider setting this to skip builds when nothing under `seeker/` changed (mirrors the `paths` filter already used by `/.github/workflows/ci.yml`).

`seeker/vercel.json`:

```json
{ "$schema": "https://openapi.vercel.sh/vercel.json", "regions": ["iad1"] }
```

`iad1` is a default region near PostHog US and Helius; it can be changed later without other config changes.

## Environment variable matrix

| Variable                       | Production                   | Preview                                        | Notes                                                                                                                                               |
| ------------------------------ | ---------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_ENV`          | `production`                 | `preview`                                      | Drives `clientEnv.NEXT_PUBLIC_APP_ENV`; gates dev-only UI like `<ReactQueryDevtools>` and the `/spike` page (404s when `APP_ENV === "production"`). |
| `NEXT_PUBLIC_PRIVY_APP_ID`     | ✅                           | ✅                                             |                                                                                                                                                     |
| `NEXT_PUBLIC_SOLANA_RPC_URL`   | ✅ (prod domain allowlisted) | ✅ (preview domain allowlisted)                | Browser-facing Helius key. The Helius dashboard's domain allowlist must include whichever domain each environment actually serves.                  |
| `SOLANA_RPC_URL`               | ✅                           | ✅                                             | Server-only Helius key, not domain-restricted. Never set as a `NEXT_PUBLIC_` var.                                                                   |
| `NEXT_PUBLIC_POSTHOG_KEY`      | ✅                           | ✅ (may be a separate Preview PostHog project) | Absent → analytics module no-ops everywhere.                                                                                                        |
| `NEXT_PUBLIC_POSTHOG_HOST`     | ✅ (defaults to US)          | ✅                                             | Switch to the EU host string to change region.                                                                                                      |
| `NEXT_PUBLIC_KAMINO_REFERRER`  | ✅                           | ✅                                             | Referrer takes effect only on a user's first Kamino action — see `docs/integrations/kamino.md`.                                                     |
| `NEXT_PUBLIC_JUPITER_REFERRER` | reserved, unused             | reserved, unused                               | Jupiter Lend has no referral support yet — see `docs/integrations/jupiter-lend.md`.                                                                 |
| `SPIKE_WALLET_ADDRESS`         | **never set**                | optional                                       | Compat-spike-only server env; used by `scripts/compat-spike-check.mts`. Setting it in Production would be a mistake, not a feature.                 |
| `PRIVY_APP_SECRET`             | optional                     | optional                                       | Reserved for server-side token verification in the execution spec; unused in this foundation spec.                                                  |
| `DATABASE_URL`                 | ✅ (server-only)             | ✅ (server-only)                               | Injected by the Neon Marketplace integration; the pooled connection string the waitlist reads. Never set as a `NEXT_PUBLIC_` var. See "Postgres (waitlist)". |
| `NEXT_PUBLIC_APP_HOSTNAME`     | **retired**                  | **retired**                                    | Was the app-host override for the two-host split. One host now; remove it from every environment. |

Preview may point at a separate PostHog project so preview traffic doesn't pollute production funnels/cost dashboards.

## What's not covered by CI

`next build` is not part of `/.github/workflows/ci.yml` because it needs real environment variables that CI doesn't have. Vercel's own Preview builds are what actually exercise `next build` on every PR — see `docs/integrations/compat-spike.md` for how the SDK-bundling checks factor into that.

## Domains: one app, one host

Cantle is one app served on the apex `cantlefinance.xyz` (see `.kiro/steering/single-app.md`). Attach these hostnames to the **same** Vercel project:

| Hostname                     | Role                                                     |
| ---------------------------- | -------------------------------------------------------- |
| `cantlefinance.xyz`          | Apex. The whole app.                                      |
| `www.cantlefinance.xyz`      | 308 to the apex, path and query kept.                     |
| `app.cantlefinance.xyz`      | 308 to the apex (old app host), path and query kept.      |
| `waitlist.cantlefinance.xyz` | 308 to the apex (old waitlist host), path and query kept. |

Steps in Project → Settings → Domains:

1. Add `cantlefinance.xyz` and complete DNS verification.
2. Add `www.`, `app.`, and `waitlist.cantlefinance.xyz` as domains on the same project. Either let `proxy.ts` redirect them, or set each to a domain-level 308 redirect to the apex; both keep the path. Don't create a second Vercel project.

**`proxy.ts`** 308-redirects the three old hosts to the apex and applies the geo-block (Vercel's `x-vercel-ip-country` header). Every other host (the apex, localhost, `*.vercel.app` previews) passes through. Its `matcher` excludes `/ingest` (the PostHog proxy) and `/api`. Don't add Vercel-level rewrites for these paths — they'd run before the Proxy and shadow it.

### Third-party allowlists

The root layout wraps every route, so Privy and the browser Helius key load everywhere. Both external allowlists need the public origin:

- **Privy dashboard → allowed origins:** add `https://cantlefinance.xyz` (plus `http://localhost:3000` for local work, and the preview domain if you log in on previews). Missing an origin fails Privy init on that host, not just at login.
- **Helius dashboard → the browser key's domain allowlist:** add `cantlefinance.xyz`. This is the key behind `NEXT_PUBLIC_SOLANA_RPC_URL`, which ships inside the browser bundle.

⚠ **Before the first deploy, split the two Helius keys.** `NEXT_PUBLIC_SOLANA_RPC_URL` and `SOLANA_RPC_URL` currently hold the *same* key. The public one is readable by anyone who loads the page, so it must be its own key, domain-allowlisted to the public hostname (plus whatever preview/local domains you use). Keep the server key (`SOLANA_RPC_URL`) separate and un-allowlisted, and never expose it as a `NEXT_PUBLIC_` var.

### Rate limiting the waitlist (do this before launch)

`POST /api/waitlist` is public and unauthenticated by design — anyone can join a waitlist. The route already enforces JSON-only requests, a length cap, a honeypot, and an idempotent insert, and it sends no CORS headers. It does **not** rate limit.

Add a **Vercel Firewall** rate-limit rule in the dashboard (Project → Firewall) before launch:

- Match: request path `/api/waitlist`, method `POST`.
- Action: rate limit, keyed by IP, with a low per-minute allowance (a human joins a waitlist once).
- Leave `GET` traffic alone so the page itself isn't throttled.

This is dashboard configuration, not code, so it doesn't live in the repo — which is exactly why it's written down here.

## Postgres (waitlist)

Waitlist emails live only in Postgres. They never go into a PostHog event, a log line, or an error response.

### Provision

Vercel has no first-party Postgres; it comes from a Marketplace provider. Cantle uses **Neon**:

1. Vercel dashboard → **Storage** → **Create Database** → **Marketplace** → **Neon**.
2. Connect the database to the Cantle project, for the Production and Preview environments.
3. The integration injects the connection variables itself, including `DATABASE_URL` (the **pooled** URL, `sslmode=require`) — the one Cantle reads — plus `DATABASE_URL_UNPOOLED`, `POSTGRES_URL`, and the `PG*` set. Cantle ignores the rest; don't hand-edit them.
4. Redeploy so the new environment variables are present in the build and runtime.

### Driver

`@neondatabase/serverless` **1.1.0**, pinned exactly (no `^`/`~`), per `.kiro/steering/tech.md`. It's the HTTP driver, so it works from a serverless route without connection pooling on our side. `lib/waitlist/db.ts` is `server-only` and throws at call time when `DATABASE_URL` is unset, so the app still boots without a database — the waitlist route is the only thing that fails.

### Create the table

```bash
bun run migrate:waitlist
```

Creates `waitlist_signups` if it doesn't exist. It's idempotent, so re-running it is safe, and it exits with a message when `DATABASE_URL` isn't set.

⚠ **This writes to whatever database `DATABASE_URL` points at, which may be production.** Run it only with the user's explicit go-ahead, once per database (production and, separately, any dev branch). The same rule covers anything else that writes a row.

### Local development

The connection string Vercel pulls down (`vercel env pull`) points at the Neon **production** branch. For local work, create a Neon **dev branch** (a cheap copy-on-write branch of production) and put *that* branch's pooled connection string in `.env.local` as `DATABASE_URL`, then run `migrate:waitlist` against it. That way local inserts can't land in the production table.

`DATABASE_URL= bun run dev` (explicitly empty) starts the app with no database at all — useful for exercising the 500 path without any risk of a write. Bun and `@next/env` both keep an explicitly empty shell variable over a `.env` value.

Never paste a connection string into a doc, a commit, or an issue. Variable names only.
