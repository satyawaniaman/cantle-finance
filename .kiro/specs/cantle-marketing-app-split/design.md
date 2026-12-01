# Design Document: cantle-marketing-app-split

> **Superseded (2026-10-29).** Cantle is now one app on one host. The
> hostname split, the user-owned paths, and the ownership rules in this spec
> are replaced by `.kiro/steering/single-app.md`. Kept for history only.

## Overview

One Next.js deployment, two hostnames. `seeker/proxy.ts` reads the `Host` header:

- App host (`app.cantlefinance.xyz`): `/` rewrites to `/waitlist`. Every other path passes through.
- Marketing host (`cantlefinance.xyz`, `www.`): a request for an App_Path redirects (307) to the app host. Every other path passes through to the user's `(marketing)` pages (today, the placeholder `app/page.tsx`).
- Any other host (localhost, `*.vercel.app`): passes through.

The waitlist is one page, one route, one table. An email goes into Postgres (Neon via the Vercel Marketplace) and never into PostHog. The one analytics event, `waitlist_joined`, carries only `{ source: "app_domain" }`.

```mermaid
flowchart LR
  Req[request] --> Proxy[proxy.ts]
  Req -->|/ingest, /api, statics| Skip[matcher skips Proxy]
  Proxy -->|app host, path /| Rewrite[rewrite to /waitlist]
  Proxy -->|marketing host, App_Path| Redirect[307 to app host]
  Proxy -->|anything else| Next[pass through]
  Rewrite --> Page["app/(app)/waitlist/page.tsx"]
  Page --> Form[waitlist-form.tsx]
  Form -->|POST /api/waitlist| Route[app/api/waitlist/route.ts]
  Route --> Neon[(waitlist_signups)]
  Route -->|new row only| Event[waitlist_joined]
  Next --> Marketing["(marketing) pages, user-owned"]
```

### Facts verified while designing

| Fact | How it was checked |
|---|---|
| The file is `proxy.ts` at the project root, exporting `proxy` (or default) plus an optional static `config.matcher`. Without a matcher it runs on every request. It runs on Node.js, and a `runtime` export throws. Order: config headers, config redirects, Proxy, `beforeFiles` rewrites, filesystem routes. | `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md` |
| The installed `next/experimental/testing/server` exports `unstable_doesMiddlewareMatch`, `isRewrite`, `getRewrittenUrl`, and `getRedirectUrl`. It doesn't export the `unstable_doesProxyMatch` that proxy.md names. Under bun it needs `globalThis.AsyncLocalStorage` (from `node:async_hooks`) set before import. | Imported under bun 1.3.11 |
| The matcher below skips `/ingest`, `/ingest/`, `/ingest/e/`, `/ingest/static/array.js`, `/ingest/decide?v=3`, `/api`, `/api/waitlist`, `/logos/tslax.png`, `/favicon.ico`, `/robots.txt`, `/_next/static/*`, and `/_vercel/*`. It runs on `/`, `/waitlist`, `/blog/post`, `/ingestion-notes`, and `/apiary`. | `unstable_doesMiddlewareMatch` with `skipTrailingSlashRedirect: true` |
| `NextRequest.nextUrl.host` follows the request URL, not the `Host` header, so the Proxy reads the header. `NextResponse.redirect(url)` defaults to 307. | Constructed under bun |
| Two route groups resolving the same URL is a build error ("conflicting paths"). | `.../file-conventions/route-groups.md` |
| `@neondatabase/serverless` latest is 1.1.0 (engines `node >= 19`). | `registry.npmjs.org/@neondatabase/serverless/latest`, 2026-09-29 |
| Postgres on Vercel comes from Marketplace providers, not a first-party product. | `vercel.com/docs/postgres` (updated 2026-01-13) |
| The local env already has the Vercel Neon integration's variables: `DATABASE_URL` (pooled, `sslmode=require`), `DATABASE_URL_UNPOOLED`, `POSTGRES_URL` (same value as `DATABASE_URL`), and `PG*`. `z.url()` accepts the `DATABASE_URL` value. | Names and shapes only; no values printed |
| `z.string().trim().toLowerCase().pipe(z.email().max(254))` turns `"  Foo@Bar.COM "` into `"foo@bar.com"` and rejects `"a@b"` and a 255-character address. | zod 4.6.5 under bun |
| Bun 1.3.11 and `@next/env` both keep an explicitly empty shell variable over a `.env` value, so `DATABASE_URL= bun run dev` can't reach the database. | Scratch directory with a fake `.env` |
| `app/(marketing)/` in `.prettierignore` makes prettier ignore `app/(marketing)/blog/page.tsx` but not `app/(app)/waitlist/page.tsx`. | `prettier --file-info` |
| `lib/env/server.ts` builds `serverEnv` from a literal object, so a new schema key without a literal read there is always `undefined`. | `seeker/lib/env/server.ts` |
| `analyticsHeaders()` returns the `x-seeker-*` identity headers that `captureServer` reads, or `{}` without a key. | `seeker/lib/analytics/client.ts` |

## Guardrails already in place

The Planner added these while writing this spec, so they apply before any card runs:

- `.kiro/steering/marketing-app-split.md` (always included): the User_Owned_Paths, shared files, routing rules, and the no-DB-writes-without-approval rule.
- `seeker/AGENTS.md`: a "User-owned files" section for agents that don't read Kiro steering.
- `seeker/.prettierignore`: `app/(marketing)/`.
- Handoff paths are now per spec (`.kiro/specs/<spec-id>/handoffs/<task-id>.md`) in `agent-workflow.md`, `execute-task/SKILL.md`, and `AGENTS.md`. This spec's ids (1.1, 3.1, ...) would otherwise overwrite `seeker-foundation`'s handoffs.

## Hostname routing: `seeker/proxy.ts`

```ts
import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

// Hostname routing for the marketing/app split. Rules live in
// .kiro/steering/marketing-app-split.md. No imports beyond next/server.

// NEXT_PUBLIC_APP_HOSTNAME overrides the app host for local testing,
// e.g. "localhost:3000".
const APP_HOST = (
  process.env.NEXT_PUBLIC_APP_HOSTNAME || "app.cantlefinance.xyz"
).toLowerCase()

const MARKETING_HOSTS = new Set(["cantlefinance.xyz", "www.cantlefinance.xyz"])

// Every top-level path the (app) route group serves.
const APP_PATHS = ["/waitlist"]

// Where the app host's root lands. Revisit when the comparison table ships.
const APP_HOME = "/waitlist"

function isAppHost(host: string): boolean {
  if (host === APP_HOST) return true
  // "app.cantlefinance.xyz:3000" still counts when APP_HOST has no port.
  return !APP_HOST.includes(":") && host.split(":")[0] === APP_HOST
}

function isAppPath(pathname: string): boolean {
  return APP_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}

export function proxy(request: NextRequest) {
  // The Host header, not nextUrl.host, which follows the request URL.
  const host = (request.headers.get("host") ?? "").toLowerCase()
  const { pathname, search } = request.nextUrl

  if (isAppHost(host)) {
    if (pathname !== "/") return NextResponse.next()
    const url = request.nextUrl.clone()
    url.pathname = APP_HOME
    return NextResponse.rewrite(url)
  }

  if (MARKETING_HOSTS.has(host.split(":")[0]) && isAppPath(pathname)) {
    const target = new URL(`${pathname}${search}`, `https://${APP_HOST}`)
    return NextResponse.redirect(target, 307)
  }

  return NextResponse.next()
}

export const config = {
  // Never drop the ingest or api exclusions (marketing-app-split.md).
  matcher: [
    "/((?!ingest(?:/|$)|api(?:/|$)|_next/static|_next/image|_vercel|.*\\.[a-zA-Z0-9]+$).*)",
  ],
}
```

- Only `proxy` and `config` are exported. The matcher stays a string literal because Next analyzes it statically.
- Rewrite, not redirect, on the app host root, so the address bar keeps `app.cantlefinance.xyz/`.
- The app host passes non-App_Paths through on purpose. Blocking them would also block metadata routes like `/icon` and `/opengraph-image`, which have no extension and do reach the Proxy.
- Only App_Paths redirect off the marketing host, so the redirect can't be steered to another path or host (`//evil.com/x` isn't an App_Path).
- With `NEXT_PUBLIC_APP_HOSTNAME=localhost:3000`, `localhost:3000/` shows the waitlist, and `/spike` and other pages still pass through.
- `next.config.ts` has a stale comment ("No proxy.ts: ..."). Card 1.3 updates it to say `proxy.ts` exists and its matcher excludes `/ingest`.

## Waitlist

### Contract: `lib/waitlist/schema.ts` (card 1.2)

Importable from both the client form and the server route. It imports only `zod`.

```ts
import { z } from "zod"

export const WAITLIST_API_PATH = "/api/waitlist"

/** Longest address SMTP allows (RFC 5321). */
export const MAX_EMAIL_LENGTH = 254

export const waitlistRequestSchema = z.object({
  // Trim and lowercase first, so the form and the route normalize alike.
  email: z.string().trim().toLowerCase().pipe(z.email().max(MAX_EMAIL_LENGTH)),
  // Honeypot, hidden from people. A non-empty value means a bot.
  website: z.string().max(200).optional(),
})

/** What the form sends. */
export type WaitlistRequest = z.input<typeof waitlistRequestSchema>
/** What the route works with after parsing (email normalized). */
export type WaitlistSignup = z.output<typeof waitlistRequestSchema>

/** Every response body. The status code carries the reason. */
export interface WaitlistResponse {
  ok: boolean
}
```

HTTP contract for `POST /api/waitlist`, fixed here so the form (3.2) and the route (3.1) can be built in the same wave:

| Case | Status | Body | Row written | Event |
|---|---|---|---|---|
| `content-type` isn't `application/json` (a `; charset=` suffix is fine) | 400 | `{ "ok": false }` | no | no |
| Body isn't JSON, or the schema fails | 400 | `{ "ok": false }` | no | no |
| Honeypot non-empty | 200 | `{ "ok": true }` | no | no |
| New email | 200 | `{ "ok": true }` | yes | `waitlist_joined` |
| Duplicate email | 200 | `{ "ok": true }` | no | no |
| Any database error, including `DATABASE_URL` unset | 500 | `{ "ok": false }` | no | no |

Only `POST` is exported, so other methods get Next's 405.

### Storage: `lib/waitlist/db.ts` (card 3.1)

```ts
import "server-only"

import { neon, type NeonQueryFunction } from "@neondatabase/serverless"

import { serverEnv } from "@/lib/env/server"

// Confirm this type name against the installed 1.1.0 typings.
// ReturnType<typeof neon> widens the row type, so don't use it.
let sql: NeonQueryFunction<false, false> | null = null

function client() {
  if (!serverEnv.DATABASE_URL) throw new Error("DATABASE_URL is not configured")
  sql ??= neon(serverEnv.DATABASE_URL)
  return sql
}

/**
 * Inserts a normalized email unless it's already there. Resolves true when a
 * row was written, false for a duplicate. Throws on any database error.
 */
export async function insertWaitlistEmail(email: string): Promise<boolean> {
  const rows = await client()`
    insert into waitlist_signups (email)
    values (${email})
    on conflict (email) do nothing
    returning id
  `
  return rows.length > 0
}
```

- The missing-URL error is thrown at call time, not import time, so a build without a database still works.
- `serverEnv` already requires `SOLANA_RPC_URL`, and `withServerMetrics` imports `connection.server.ts`, which parses the same env. So the route needs the Solana var too. That's an existing coupling, accepted here.

### Migration: `scripts/migrate-waitlist.mts` (card 1.1)

```ts
#!/usr/bin/env bun
// One-shot, idempotent: creates the waitlist table if it's missing. It writes
// to whatever DATABASE_URL points at, so run it only with the user's go-ahead.
import { neon } from "@neondatabase/serverless"

import { parseEnv, serverSchema } from "@/lib/env/schema"

// Only DATABASE_URL, so a missing Solana or Privy var can't block it.
const env = parseEnv(
  serverSchema.pick({ DATABASE_URL: true }),
  process.env,
  "server"
)
if (!env.DATABASE_URL) {
  console.error("DATABASE_URL is not set (seeker/.env.local or seeker/.env)")
  process.exit(1)
}

const sql = neon(env.DATABASE_URL)
await sql`
  create table if not exists waitlist_signups (
    id bigint generated always as identity primary key,
    email text not null unique
      check (email = lower(email) and char_length(email) <= 254),
    created_at timestamptz not null default now()
  )
`
console.log("waitlist_signups is ready")
```

`package.json` script: `"migrate:waitlist": "bun scripts/migrate-waitlist.mts"`. `DATABASE_URL= bun run migrate:waitlist` exercises the unset path without touching the database (see Facts).

### Route: `app/api/waitlist/route.ts` (card 3.1)

```ts
import { NextResponse } from "next/server"

import { captureServer, withServerMetrics } from "@/lib/analytics/server"
import { insertWaitlistEmail } from "@/lib/waitlist/db"
import {
  waitlistRequestSchema,
  type WaitlistResponse,
} from "@/lib/waitlist/schema"

const ROUTE = "api/waitlist"

function reply(status: 200 | 400 | 500): Response {
  const body: WaitlistResponse = { ok: status === 200 }
  return NextResponse.json(body, { status })
}

async function handler(req: Request): Promise<Response> {
  const type = (req.headers.get("content-type") ?? "").toLowerCase()
  if (!type.startsWith("application/json")) return reply(400)

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return reply(400)
  }
  const parsed = waitlistRequestSchema.safeParse(body)
  if (!parsed.success) return reply(400)

  // Honeypot filled: look like success, store nothing.
  if (parsed.data.website) return reply(200)

  let inserted: boolean
  try {
    inserted = await insertWaitlistEmail(parsed.data.email)
  } catch (error) {
    // Name and message only: never the email, the body, or the error object.
    const reason =
      error instanceof Error ? `${error.name}: ${error.message}` : "unknown"
    console.error("[waitlist] insert failed:", reason)
    return reply(500)
  }

  if (inserted) captureServer("waitlist_joined", { source: "app_domain" }, req)
  return reply(200)
}

export const POST = withServerMetrics(ROUTE, handler)
```

### Event (card 3.1)

In `lib/analytics/events.ts`:

- `FeatureArea` gains `"waitlist"`. `"auth"` would mix signups into the wallet/login funnels.
- `EventMap` gains `waitlist_joined: { source: "app_domain" }`, commented as "one per new signup row; never carries the email".
- `EVENT_AREA.waitlist_joined = "waitlist"`.
- It feeds one funnel: an app-host `$pageview`, then `waitlist_joined`. `sanitizeProps` would drop an `email` key anyway, but none is ever passed.

`.kiro/skills/add-analytics-event/SKILL.md` lists the `FeatureArea` values, so 3.1 adds `"waitlist"` there too.

### Page and form (card 3.2)

`app/(app)/waitlist/page.tsx` is a server component:

- `export const metadata: Metadata = { title: "Cantle waitlist" }`. The Planner's runtime check greps for this exact `<title>`.
- It renders a heading "Join the Cantle waitlist", one line "Get an email when borrowing opens.", and `<WaitlistForm />`. The copy stays this minimal. The user can change it.
- It imports the form as `@/app/(app)/waitlist/waitlist-form`, like the spike page does.

`app/(app)/waitlist/waitlist-form.tsx` (`"use client"`):

- A `<form noValidate>` with a visible `<label>` bound to `<input type="email" name="email" autoComplete="email" required maxLength={MAX_EMAIL_LENGTH}>`, plus a `Button` from `@/components/ui/button`.
- The honeypot is `<div hidden><input name="website" tabIndex={-1} autoComplete="off" /></div>`. `hidden` keeps it out of the accessibility tree.
- On submit, it runs `waitlistRequestSchema.safeParse`. On failure it shows "Enter a valid email address." and sets `aria-invalid`, with no network call.
- Otherwise it calls `fetch(WAITLIST_API_PATH, { method: "POST", headers: { "content-type": "application/json", ...analyticsHeaders() }, body: JSON.stringify({ email, website }) })`. The identity headers let `waitlist_joined` join the browser session.
- 200 shows "You're on the list." 400 shows "Enter a valid email address." A 500 or network error shows "Something went wrong. Try again in a minute."
- The button is disabled with `aria-busy` while a request is pending. Status messages render in an `aria-live="polite"` region.
- It uses the existing tokens and fonts only (`font-heading`, `text-muted-foreground`, `border-input`, `bg-background`), per `design.md`. No new dependencies, colors, or fonts. There's no `(app)` layout; the root layout already wraps every route.

## Security

The waitlist route is public and unauthenticated by design, since anyone can join a waitlist.

- In code: JSON-only requests, a 254-character cap, a honeypot, and an idempotent insert that returns the same response for new and duplicate emails, so nobody can probe which emails are on the list. No email reaches a log, event, or response body. Requiring `application/json` also forces a CORS preflight for cross-site browser posts, and the route sends no CORS headers, so other sites can't submit from a visitor's browser.
- Not in code: rate limiting. Before launch, the user should add a Vercel Firewall rate-limit rule on `POST /api/waitlist` in the dashboard. Card 1.4 documents it.
- Local `DATABASE_URL` from the Vercel integration may point at the production branch. The docs recommend a Neon dev branch URL in `.env.local`, and nothing in this spec writes rows without the user's go-ahead.

## Env and dependencies (card 1.1)

- `package.json`: `"@neondatabase/serverless": "1.1.0"` in `dependencies`, plus the `migrate:waitlist` script.
- `lib/env/schema.ts`, in `serverSchema`: `DATABASE_URL: url.optional()`, with a comment. It's optional because the app boots without it; `db.ts` throws at call time.
- `lib/env/server.ts`: add `DATABASE_URL: process.env.DATABASE_URL` to the literal object.
- `.env.example`, client section: `NEXT_PUBLIC_APP_HOSTNAME=` with the comment "App host for proxy.ts; default app.cantlefinance.xyz. Set localhost:3000 to test the app host locally. Read only by proxy.ts (optional)". It stays out of `clientSchema`, because `proxy.ts` must not import the env module, which throws on unrelated missing vars.
- `.env.example`, server section: `DATABASE_URL=` with the comment "Postgres (Neon via Vercel Marketplace) connection string for the waitlist table (optional)".

## Docs (card 1.4)

- `docs/integrations/vercel.md`: append two sections and don't rewrite the existing ones.
  - Domains: attach `cantlefinance.xyz`, `www.cantlefinance.xyz` (redirecting to the apex), and `app.cantlefinance.xyz` to the one project. Privy's allowed origins need both `https://` origins, because the root layout loads Privy on every page. The Helius browser key's allowlist needs both hostnames. Routing lives in `proxy.ts`. Add the Firewall rate-limit recommendation.
  - Postgres (waitlist): Storage → Marketplace → Neon, connected to the project. It injects `DATABASE_URL` (the pooled URL Cantle reads) and related vars. Package `@neondatabase/serverless` 1.1.0. Run `bun run migrate:waitlist` once per database, with the user's go-ahead. Prefer a Neon dev branch URL in `.env.local` for local work.
  - Env matrix rows: `DATABASE_URL` (Production and Preview, server-only) and `NEXT_PUBLIC_APP_HOSTNAME` (unset in Production; optional in Preview).
- `docs/integrations/posthog.md`: replace the "No `proxy.ts` file is needed..." line. `proxy.ts` now exists for hostname routing, and its matcher excludes `/ingest`, so the rewrites are unaffected.
- `docs/roadmap.md`: append `## 7. cantle-marketing-app-split` (runs alongside spec 1, depends on 0) with a one-paragraph scope. Add one sentence to spec 1: its comparison table ships read-only under `app/(app)/` on `app.cantlefinance.xyz`, and borrowing stays locked until spec 2.
- `.kiro/steering/tech.md`:
  - Add a pinned-versions row for `@neondatabase/serverless` 1.1.0.
  - In the directory layout, add `proxy.ts` (hostname routing), `app/(app)/` (product routes), `app/(marketing)/` (user-owned), and `lib/waitlist/`.
- `seeker/AGENTS.md` and `seeker/README.md`: add `bun run migrate:waitlist` to the command lists, noting that it writes to the database. In AGENTS.md, leave the `nextjs-agent-rules` block byte for byte.

## Error handling

| Situation | Behavior |
|---|---|
| Wrong content type, bad JSON, invalid or too-long email | `400 { ok: false }`, no write |
| Duplicate email | `200 { ok: true }`, no write, no event |
| Honeypot filled | `200 { ok: true }`, no write, no event |
| `DATABASE_URL` unset | `insertWaitlistEmail` throws; the route logs name and message and returns `500 { ok: false }` |
| Database unreachable or query error | Same 500 path |
| `/ingest/*`, `/api/*`, or a static file on any host | The Proxy never runs (matcher) |
| Marketing host, App_Path | 307 to the same path and query on the app host |
| Any other host (localhost, previews) | Pass through |

## Work breakdown

| Wave | Card | Owned files | Consumes |
|---|---|---|---|
| 0 | 1.1 Env, dependency, migration | `package.json`, `bun.lock`, `lib/env/schema.ts`, `lib/env/server.ts`, `.env.example`, `scripts/migrate-waitlist.mts` | none |
| 0 | 1.2 Waitlist contract | `lib/waitlist/schema.ts` | none |
| 0 | 1.3 Proxy | `proxy.ts`, `next.config.ts` (the one comment) | none |
| 0 | 1.4 Docs | `docs/integrations/vercel.md`, `docs/integrations/posthog.md`, `docs/roadmap.md`, `.kiro/steering/tech.md`, `AGENTS.md` and `README.md` (command lists only) | none |
| 1 | 3.1 Waitlist backend | `lib/waitlist/db.ts`, `app/api/waitlist/route.ts`, `lib/analytics/events.ts`, `.kiro/skills/add-analytics-event/SKILL.md` | 1.1, 1.2 |
| 1 | 3.2 Waitlist page and form | `app/(app)/waitlist/page.tsx`, `app/(app)/waitlist/waitlist-form.tsx` | 1.2, plus the HTTP contract above |
| 1 | 3.3* Proxy test (optional) | `proxy.test.ts` | 1.3 |

```mermaid
flowchart LR
  T1_1["1.1 env + dep + migration"] --> T3_1["3.1 backend"]
  T1_2["1.2 contract"] --> T3_1
  T1_2 --> T3_2["3.2 page + form"]
  T1_3["1.3 proxy"] --> T3_3["3.3* proxy test"]
  T1_4["1.4 docs"]
```

1.1 is the only card that touches `package.json` or `bun.lock`. Nothing requires it to run alone.

## Open follow-ups (not in this spec)

1. The root layout's `<Providers>` (Privy, Query, PostHog) also wrap the marketing pages, so Privy's SDK loads on the landing page. Moving it into an `(app)` layout changes the user's pages (theme toggle, PostHog provider), so that's the user's call.
2. The app host passes marketing paths through, so `app.cantlefinance.xyz/blog` would render a marketing page. A canonical-URL pass can fix this once the marketing routes exist.
3. When `seeker-read-layer-compare` adds its page under `app/(app)/`, add the path to `APP_PATHS` and decide whether `APP_HOME` moves.
4. Rate limiting, via a Vercel Firewall rule (dashboard).
