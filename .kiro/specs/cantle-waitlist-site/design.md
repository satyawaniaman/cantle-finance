# Design: Cantle waitlist site

> **Superseded (2026-10-29).** The waitlist host and the waitlist UI are
> retired at launch. The steering exception this spec relied on is replaced
> by `.kiro/steering/single-app.md`. `lib/waitlist/` points and leaderboard
> logic may be reused for Rewards. Kept for history only.

Spec id: `cantle-waitlist-site`. Branch: `marketing` (verified this pass:
`git branch --show-current` → `marketing`; `git log --oneline -1` →
`50fd0f9 chore: grant cantle-waitlist-site ownership of the waitlist stack`).
No git worktree.

Requirement source: `.kiro/specs/cantle-waitlist-site/requirements.md`, read
against the verbatim user messages and the always-included Steering_Docs.
Where this design and the ownership grant in `marketing-app-split.md`
("Exception (active): the `cantle-waitlist-site` spec") appear to disagree,
**the grant wins and the gap is a blocker, not an improvisation.**

## The two hard stops, stated first

1. **No migration is ever executed.** `scripts/migrate-waitlist-site.mts` is
   written, typechecked, and read. It is never run, and
   `bun run migrate:waitlist-site` is never invoked. `DATABASE_URL` may point
   at production. Creating the tables is the user's call, run by the user.
   Nothing in this design is verified by querying a live database.
2. **No mail reaches the network from an agent's machine.** The Resend client
   is never constructed outside a stub. `resend.emails.send` is called only
   by `lib/email/resend.ts`, which no test imports. Verification mail to a
   third-party address is out of the question, including as a "quick check".

If either stop would have to be crossed to make a gate pass, the executor
files a blocker and stops.

## Overview

One new host, `waitlist.cantlefinance.xyz`, served by the same deployment
through a hostname branch in `proxy.ts`. A new `app/(waitlist)` route group
holds two routes: `/join` (screens 1 and 2 — email, then code) and
`/join/status` (screen 3). Four new route handlers under
`app/api/waitlist/**` carry every byte of state: `send-code`, `verify`,
`status`, `leaderboard`. The existing `POST /api/waitlist` and
`components/waitlist-form.tsx` are untouched and keep serving the app host's
`/waitlist` page.

The flow is: email → a 6-digit CSPRNG code, HMAC'd at rest and mailed through
Resend → a signed, HTTP-only session cookie on successful verification → a
status page showing a derived position, a points total summed from
`point_events`, and a pseudonymous leaderboard. Postgres holds the only copy
of every email address. Nothing derived from an address reaches a cookie, a
URL, a log line, a PostHog property, or a response body.

The schema extension is additive and re-runnable: four `create table if not
exists`, two `alter table ... add column if not exists`, one
`create sequence if not exists`, and six indexes. No `drop`, no destructive
`alter`, no data migration. Every row that exists today survives as an
unverified signup — `verified_at` is nullable and `member_no` is unset, which
is exactly correct for a row written before verification existed.

The locked light theme applies with no theme code at all: the root
`ThemeProvider` is `forcedTheme="light"` (verified in
`components/theme-provider.tsx`), and an `app/(waitlist)` group with no
`.dark` wrapper inherits the `:root` tokens. That confirms assumption **A3**.
`design.md`'s two-surface table does not mention a third host; this design
does not edit it, and the gap stays recorded here.

## Stack, locked

| Concern | Choice | Why this and not the alternative |
|---|---|---|
| Framework | Next.js 16.3.4, App Router, Node runtime (the default for route handlers — `route.md` lists `runtime = 'nodejs'`) | Already the app. `node:crypto` needs Node, not Edge. |
| Hostname routing | `proxy.ts` + `Host` header | The existing, steering-mandated mechanism. |
| Database | Postgres (Neon) via `@neondatabase/serverless@1.1.0`, HTTP driver | Already installed and already the waitlist store. |
| Transactions | `sql.transaction([...])` — non-interactive batch (verified: `NeonQueryFunction.transaction` at `index.d.ts:884`) for non-branching batches; single self-guarded statements everywhere a branch is needed | The HTTP driver has no interactive transaction. Correctness rests on `where … is null` guards plus unique indexes, not on `BEGIN`. |
| Validation | `zod@4.6.5` | Already the project's validator; `lib/waitlist/schema.ts` sets the pattern. |
| Crypto | `node:crypto` — `randomInt`, `hkdfSync`, `createHmac`, `timingSafeEqual` | **Verified all four run under bun 1.3.11** (`randomInt(0, 1e6)`, `hkdfSync("sha256", …, 32)` → 32 bytes, `timingSafeEqual` on two 32-byte digests → `true`). No dependency, no `Math.random()`. |
| Mail | `resend`, pinned exactly | The user's instruction. |
| Tests | `bun:test`, `fast-check@4.10.2` for the serializer property | Already installed. No DOM test tooling is added (Req 26.11). |
| Analytics | `capture` / `captureServer` from the existing catalog | Catalog-first rule. |

### The one new dependency

`resend`, pinned with no `^`/`~`. **Verified against the registry this pass:**
`registry.npmjs.org/resend/latest` → `resend-6.32.1.tgz`. Its metadata, read
from the same packument:

- `dependencies`: `postal-mime@2.7.6`, `standardwebhooks@1.1.1` — so the
  lockfile diff is three packages, not one. Record all three in the handoff.
- `peerDependencies`: `@react-email/render` (`peerDependenciesMeta` marks it
  **optional**) — not installed, not needed. The templates are plain HTML and
  text strings, so React Email never enters the tree.
- `engines`: `node >= 20`.

The implementer re-resolves `latest` at install time and pins whatever is
current, recording the version in the handoff (Req 23.2/23.3). This is the
only dependency added; anything else is a blocker, not an install.

### Verified absent, and what each absence decides

| Not installed | Consequence for this design |
|---|---|
| jsdom, `@testing-library/*`, happy-dom | Accessibility and rendered markup are **hand-verified against the source with a written record** (Req 26.11). No dependency is added to change that. |
| any password-hashing library | Code digests are keyed HMAC-SHA256, not bcrypt/argon2. See "Why HMAC and not a bare hash". |
| `@react-email/render` | Templates are string literals. |

### A constraint that shapes every module boundary

`node_modules/server-only/index.js` is a bare `throw`, and its `exports` map
serves `empty.js` only under the `react-server` condition (both read this
pass). **Verified under bun:** `await import("server-only")` throws
`"This module cannot be imported from a Client Component module…"`.

So **any module a `bun:test` file imports must not import `server-only`** —
directly or transitively. That is the reason the pure/impure split below
exists, and it is not stylistic: it is the difference between a testable
module and one that cannot be loaded by the test runner. Every file named
`*.server.ts` in this design carries `server-only` and has **no test file**;
every tested file is free of it.

## File tree

Paths relative to `seeker/`. `NEW` unless marked.

```
proxy.ts                                 SHARED · additive: waitlist-host branch
package.json / bun.lock                  SHARED · additive: resend only
.env.example                             SHARED · additive: WAITLIST_SESSION_SECRET
lib/analytics/events.ts                  SHARED · additive: 4 keys + 4 EVENT_AREA entries

app/(waitlist)/
  layout.tsx                             server · group metadata, skip link, header/main/footer
  join/
    page.tsx                             server · screens 1-2 shell + <JoinScreens/>
    status/
      page.tsx                           server · cookie gate, then <StatusPanel/> + <LeaderboardPanel/>

app/api/waitlist/
  route.ts                               EXISTING · untouched (Req 11.12, 24.6)
  send-code/route.ts                     POST
  verify/route.ts                        POST
  status/route.ts                        GET
  leaderboard/route.ts                   GET

components/waitlist/
  split-layout.tsx                       server · the sm:grid-cols-2 shell + dot grid slot
  dot-grid.tsx                           server · inline SVG, aria-hidden, no asset
  join-screens.tsx                       "use client" · the step machine (email | code)
  email-step.tsx                          screen 1 form body
  code-step.tsx                           screen 2 form body
  field.tsx                               label + input + aria wiring
  notice.tsx                              the always-present aria-live region
  access-code-note.tsx                   "use client" · the UI-only placeholder disclosure
  status-panel.tsx                       "use client" · GET /status, position + stats
  leaderboard-panel.tsx                  "use client" · GET /leaderboard, fires the view event
  leaderboard-table.tsx                   presentational <table>, rows passed in
  stat.tsx                                label/value pair
  wl-num.tsx                              the group's ONLY numeral wrapper

lib/waitlist/
  schema.ts                              EXISTING · read-only by choice (see below)
  db.ts                                  EXISTING · one additive export: waitlistSql()
  queries.server.ts                      every new SQL statement, in one reviewable file
  config.server.ts                       lazy env parse + memoized derived keys
  session.server.ts                      cookie read/write via next/headers
  host.ts            host.test.ts         pure, dependency-free · hosts + paths + waitlistUrl()
  api.ts             api.test.ts          pure · zod schemas, request/response types, reason enum
  codes.ts           codes.test.ts        pure · generate / digest / compare / expiry / burn
  keys.ts            keys.test.ts         pure · hkdf domain separation
  session.ts         session.test.ts      pure · sign / verify the cookie payload
  rate-limit.ts      rate-limit.test.ts   pure · window + cap arithmetic
  points.ts          points.test.ts       pure · constants + sum
  leaderboard.ts     leaderboard.test.ts  pure · pseudonym + the serializer that cannot emit an email

lib/email/
  verification-code.ts  verification-code.test.ts   pure · template -> {subject, html, text}
  send.ts               send.test.ts                 pure orchestration, injectable sender
  resend.ts                                          server-only · the ONLY resend.emails.send call

scripts/
  migrate-waitlist-site.mts              the additive migration · NEVER EXECUTED

components/marketing/waitlist-dialog.tsx            DELETED (Req 24.1)
components/marketing/{site-header,hero,waitlist-band}.tsx   edited: link, not dialog
app/(marketing)/blog/[slug]/page.tsx                        edited: link, not dialog
```

`lib/waitlist/schema.ts` **is** inside the grant, and is still treated as
read-only: `components/waitlist-form.tsx` and `POST /api/waitlist` both
depend on it and both must keep working unchanged (Req 11.12, 24.6).
`lib/waitlist/api.ts` imports `MAX_EMAIL_LENGTH` from it and re-declares the
email rule identically; `api.test.ts` asserts the two schemas agree on a
shared fixture corpus, so the duplication cannot drift silently.

`lib/waitlist/db.ts` gains exactly one additive export — `waitlistSql()`,
returning the cached `NeonQueryFunction` the private `client()` already
builds. `insertWaitlistEmail` is not touched. Every new statement lives in
`queries.server.ts`.

Not created, deliberately: `app/(waitlist)/opengraph-image.tsx`,
`robots.ts`, `sitemap.ts`, a `not-found.tsx` for the group, and an
`error.tsx`. Reasons under "Deliberate omissions".

## Routing

### The group's path segment: `/join`

Verified occupied top-level paths (`find app -type d`): `/` (the
`(marketing)` group — `app/page.tsx` is already gone), `/waitlist` (the
`(app)` group), `/blog`, `/spike`. `/join` collides with none of them, and
two pages resolving to one URL is a hard build error in Next 16. It is also
short enough to say out loud, which matters for a host whose whole job is
being marketable.

```
WAITLIST_HOME  = "/join"
WAITLIST_PATHS = ["/join"]        // prefix-matched, so /join/status is covered
```

**Where `WAITLIST_PATHS` lives.** Requirement 4.2 **as amended** (see
`requirements.md` → "Amendments (design-review pass)") says `proxy.ts` shall
*consume* the constant, declared in `lib/waitlist/host.ts`. That amendment was
landed in `requirements.md` before this design was revised, so nothing here
reads a requirement "by intent": the letter and the design now agree, and
there is no fallback branch for an executor to decide.

The mechanical reason behind the amendment, restated so a reviewer does not
have to go looking: nothing in `proxy.ts` can consume the constant.
`APP_PATHS` has a consumer — the marketing host's redirect — but the mirror
of that rule for the waitlist host is exactly what Req 4.5 ("the marketing
host … passes everything else through") and Req 4.8 (duplicate reachability
is accepted) forbid. Req 4.3 gives the waitlist branch a bare
`pathname !== "/"` test. A module-level `const` with no consumer is an
`@typescript-eslint/no-unused-vars` finding, so declaring it in `proxy.ts`
would trade a satisfied requirement for a failed gate. Re-exporting it from
`proxy.ts` is not an escape hatch either: `proxy.md` states the file "must
export a single function, either as a default export or named `proxy`" plus
the optional `config` (read this pass), so a third export is at best
unspecified behaviour.

### `lib/waitlist/host.ts` — one source for every host string

Requirement 24.4 forbids a second hardcoded hostname in a component, so the
host cannot be declared inside `proxy.ts` and re-typed in `site-header.tsx`.
`lib/waitlist/host.ts` is the single declaration of **every** host string
this spec needs — the waitlist host, its scheme, its paths, and the marketing
origin the group's two outbound links point at — and **`proxy.ts` imports
it**:

```ts
// lib/waitlist/host.ts — zero imports. This file is in proxy.ts's bundle;
// keep it that way.
export const WAITLIST_HOST = (
  process.env.NEXT_PUBLIC_WAITLIST_HOSTNAME || "waitlist.cantlefinance.xyz"
).toLowerCase()

/** http for a localhost override, https otherwise. */
export const WAITLIST_SCHEME = WAITLIST_HOST.startsWith("localhost")
  ? "http"
  : "https"

/** Where the group's two outbound links point. Mirrors MARKETING_ORIGIN. */
export const MARKETING_URL = "https://cantlefinance.xyz"

export const WAITLIST_HOME = "/join"
export const WAITLIST_PATHS = ["/join"]

export function isWaitlistHost(host: string): boolean
export function isWaitlistPath(pathname: string): boolean
/** Absolute URL on the waitlist host. Defaults to WAITLIST_HOME. */
export function waitlistUrl(path?: string): string
// `${WAITLIST_SCHEME}://${WAITLIST_HOST}${path ?? WAITLIST_HOME}`
```

**`WAITLIST_SCHEME` is not decoration.** `.env.example` documents
`NEXT_PUBLIC_WAITLIST_HOSTNAME=localhost:3000` for local testing, and a
hardcoded `https://` would point all four marketing CTAs — the one change Req
24 exists to make — at `https://localhost:3000/join`, which fails in
development. One line derives it; `host.test.ts` covers both branches rather
than asserting `https://` unconditionally.

**`MARKETING_URL` exists because the group layout needs it.** The header
wordmark links to the marketing host and the footer links to
`cantlefinance.xyz`. `MARKETING_ORIGIN` in `app/(marketing)/layout.tsx` is a
non-exported `const` (verified this pass) in a file Req 2.5 restricts to the
dialog removal, so it cannot be imported. Declaring the value here keeps the
design's own single-declaration rule true instead of smuggling a third
hardcoded hostname into a component. The duplication with
`app/(marketing)/layout.tsx` is real and accepted: that file is not editable
by this spec, and one `const` in an owned file is the smallest honest answer.

`process.env.NEXT_PUBLIC_WAITLIST_HOSTNAME` is read as a literal member
expression, which is what makes the bundler inline it into client bundles and
what lets `proxy.ts` read it at runtime — the same pattern `proxy.ts` already
uses for `NEXT_PUBLIC_APP_HOSTNAME` and `instrumentation-client.ts` uses for
`NEXT_PUBLIC_POSTHOG_KEY`. It is **not** added to `clientSchema`, so
`lib/env/schema.ts` and `lib/env/client.ts` stay untouched (Req 4.9, A5).

`isWaitlistHost` mirrors `isAppHost`'s port tolerance exactly:
`host === WAITLIST_HOST`, or — when `WAITLIST_HOST` carries no port —
`host.split(":")[0] === WAITLIST_HOST`.

**The one existing line this spec changes in `proxy.ts`.** Its header comment
currently ends `No imports beyond next/server.` Adding the import makes that
sentence false, so it is amended to name the one exception. That is a
one-word edit to a comment, declared here so the Planner sees it rather than
finding it:

```diff
-// .kiro/steering/marketing-app-split.md. No imports beyond next/server.
+// .kiro/steering/marketing-app-split.md. No imports beyond next/server and
+// the dependency-free @/lib/waitlist/host.
+import { isWaitlistHost, WAITLIST_HOME } from "@/lib/waitlist/host"
```

Two symbols, both used in the new branch. Importing `WAITLIST_PATHS` as well
would be an unused import and a lint finding — see the note above.

**That comment edit is sanctioned by name in Req 2.3a**, added to
`requirements.md` in this pass. It is the only change to a pre-existing line
in any shared file that this spec makes, and no executor has to judge whether
it counts as a restructure. There is no blocker fallback, because there is no
longer an ambiguity to fall back from.

**Why importing `host.ts` into `proxy.ts` does not violate `proxy.md`.** The
doc's warning — "Proxy is meant to be invoked separately of your render code
and in optimized cases deployed to your CDN … you should not attempt relying
on shared modules or globals" (read this pass) — is about shared *state*: the
sentence immediately after it says "To pass information from Proxy to your
application, use headers, cookies, rewrites, redirects, or the URL."
`host.ts` has zero imports, zero mutable state, and nothing to pass: the
bundler inlines its constants into the proxy bundle exactly as it already
inlines `NEXT_PUBLIC_APP_HOSTNAME`. The constraint this places on the module
is permanent and absolute: **`lib/waitlist/host.ts` must never gain an
import.** Anything it needs is written out literally. That is the price of
satisfying 24.4 with one declaration.

### The branch, and why it goes last

```ts
export function proxy(request: NextRequest) {
  const host = (request.headers.get("host") ?? "").toLowerCase()
  const { pathname, search } = request.nextUrl

  if (isAppHost(host)) { /* UNCHANGED */ }

  // NEW: mirrors the app host exactly — / rewrites, everything else passes.
  if (isWaitlistHost(host)) {
    if (pathname !== "/") return NextResponse.next()
    const url = request.nextUrl.clone()
    url.pathname = WAITLIST_HOME
    return NextResponse.rewrite(url)
  }

  if (MARKETING_HOSTS.has(host.split(":")[0]) && isAppPath(pathname)) { /* UNCHANGED */ }
  return NextResponse.next()
}
```

The waitlist branch sits **after** the app-host branch, not before.
Requirement 4.5 demands the app-host rule be unchanged, and "unchanged" is
strongest when nothing can preempt it. The consequence, stated: if a tester
sets both `NEXT_PUBLIC_APP_HOSTNAME` and `NEXT_PUBLIC_WAITLIST_HOSTNAME` to
`localhost:3000`, the app host wins and `/` rewrites to `/waitlist`. To test
the waitlist host locally, set **only** `NEXT_PUBLIC_WAITLIST_HOSTNAME`.

The `matcher` is not touched. Its `/ingest` and `/api` exclusions are
absolute; a diff that drops either is rejected outright.

The branch needs only `pathname !== "/"`, so **no routing branch consumes
`WAITLIST_PATHS`** — it documents the group's surface and is consumed by
`isWaitlistPath` and `host.test.ts`. Saying so is more useful than inventing
a redirect the requirements forbid.

### Reachability on the other hosts

`/join` and `/join/status` are reachable on `cantlefinance.xyz` and
`app.cantlefinance.xyz` too, because both hosts pass unknown paths through.
This is an **accepted, documented consequence** (Req 4.8), not a defect. The
marketing host's `APP_PATHS` redirect is unchanged and `WAITLIST_PATHS` is
not added to it. The cost is a duplicate URL for the same screen; the
alternative — a third redirect rule — changes marketing-host behaviour,
which 4.5 forbids. The session cookie sets no `Domain`, so a session minted
on one host is not sent to another; a visitor who verifies on
`cantlefinance.xyz/join` gets a session scoped to that host and a working
status page there. That is strange but not broken, and it is the price of
4.5 + 4.8.

## Database

### The migration script

`scripts/migrate-waitlist-site.mts` — a new file matching the granted
`scripts/migrate-waitlist*.mts` pattern. `scripts/migrate-waitlist.mts` stays
exactly as it is and keeps owning `create table waitlist_signups`. The new
script opens with the same `parseEnv(serverSchema.pick({ DATABASE_URL: true
}), process.env, "server")` guard, prints what it did, and carries a
top-of-file banner repeating hard stop 1.

**Run order, stated in the banner and in the handoff:
`migrate:waitlist` first, then `migrate:waitlist-site`.** `alter table
waitlist_signups add column if not exists …` errors if the *table* is absent
— `if not exists` guards the column, not the table — so on a fresh database
the base migration has to land first. On the user's existing database
`waitlist_signups` is already there and the order is moot, but the banner
states it anyway so a fresh environment does not fail on statement 1.

`package.json` gains one script entry, `"migrate:waitlist-site": "bun
scripts/migrate-waitlist-site.mts"`, in the same commit as the `resend`
dependency (the grant allows a migration entry alongside it).

```sql
-- 1 ── verification + membership state on the existing table.
alter table waitlist_signups add column if not exists verified_at timestamptz;
alter table waitlist_signups add column if not exists member_no bigint;

create sequence if not exists waitlist_member_no_seq as bigint start with 1;

create unique index if not exists waitlist_signups_member_no_key
  on waitlist_signups (member_no);
-- Drives both the position subquery and the leaderboard's tiebreak.
create index if not exists waitlist_signups_verified_idx
  on waitlist_signups (verified_at, id)
  where verified_at is not null;

-- 2 ── one-time codes. Hash only; never the plaintext.
create table if not exists waitlist_codes (
  id          bigint generated always as identity primary key,
  signup_id   bigint not null references waitlist_signups (id) on delete cascade,
  code_hash   bytea not null,
  expires_at  timestamptz not null,
  attempts    integer not null default 0,
  consumed_at timestamptz,
  burned_at   timestamptz,
  created_at  timestamptz not null default now()
);
-- Partial on `consumed_at is null` ONLY — deliberately not on
-- `burned_at is null` too. It has to serve the verify route's candidate
-- lookup, which must be able to SEE a burned row so `locked` is reachable
-- (Req 14.6). It also serves the issue path's burnOutstanding, whose
-- narrower predicate is a filter on top of this index.
create index if not exists waitlist_codes_unconsumed_idx
  on waitlist_codes (signup_id, created_at desc)
  where consumed_at is null;

-- 3 ── points. One row per award, unique per (member, kind).
create table if not exists waitlist_point_events (
  id         bigint generated always as identity primary key,
  signup_id  bigint not null references waitlist_signups (id) on delete cascade,
  kind       text not null,
  amount     integer not null,
  created_at timestamptz not null default now()
);
create unique index if not exists waitlist_point_events_signup_kind_key
  on waitlist_point_events (signup_id, kind);

-- 4 ── rate limits, two axes, both durable. Append-only.
create table if not exists waitlist_code_sends (
  id         bigint generated always as identity primary key,
  signup_id  bigint not null references waitlist_signups (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists waitlist_code_sends_window_idx
  on waitlist_code_sends (signup_id, created_at desc);

create table if not exists waitlist_ip_attempts (
  id         bigint generated always as identity primary key,
  ip_hash    bytea not null,
  created_at timestamptz not null default now()
);
create index if not exists waitlist_ip_attempts_window_idx
  on waitlist_ip_attempts (ip_hash, created_at desc);
```

Every statement is `if not exists`. There is no `drop`, no `truncate`, no
`delete`, no `alter ... type`, no `alter ... set not null`, and no data
migration. Re-running it is a no-op.

### Which insert the "on conflict do nothing" NFR binds

`requirements.md`'s Idempotence NFR says "the signup insert stays `on conflict
do nothing`". **That binds `insertWaitlistEmail` and `POST /api/waitlist`,
which this spec leaves untouched** (verified: `lib/waitlist/db.ts` uses
`on conflict (email) do nothing returning id`, and Req 11.12 / 24.6 require it
to keep working unchanged). It is not read as binding every statement that
ever writes `waitlist_signups`.

send-code needs `on conflict (email) do update set email = excluded.email
returning id`, because `do nothing` returns **zero rows** for a duplicate
address and the id is then unavailable — and the send-code path must be
structurally identical for a new address and an existing one (Req 10.3), so
it cannot branch to a second `select`. The `do update` is a no-op write of the
same value; `created_at` and `verified_at` are untouched.

Stated as a departure rather than left for a reviewer to reconcile. If the
Planner reads the NFR as binding every insert, the non-writing alternative is
a CTE — `with ins as (insert … on conflict do nothing returning id) select id
from ins union all select id from waitlist_signups where email = $1 limit 1` —
which is one extra round trip's worth of SQL in the same statement and changes
nothing else in this design. The `do update` form is chosen for being the
shorter of two correct options, not for being the only one.

### Why these shapes

**`verified_at timestamptz` nullable, no default.** An existing row gets
`null`, which reads as "signup, not member" — correct for a row written
before verification existed (Req 11.4). Membership is `verified_at is not
null`; there is no boolean flag to drift out of sync with the timestamp.

**`member_no` from its own sequence, not from `id` and not from a row
number.** This is the answer to Open Question 3 and Req 9.3/9.4.

- A **read-time row number** over verification order is not stable: delete an
  earlier member and every later pseudonym shifts. 9.3 requires an ordinal
  that *never changes*.
- **Reusing `id`** would be stable and non-email-derived, but `id` is the
  session subject. Printing the session subject on a public leaderboard
  publishes the set of valid subject values. An attacker still cannot forge a
  signature, so it is not an exploit — but there is no reason to publish it,
  and `id` additionally leaks signup order including unverified rows, whose
  gaps reveal the unverified count.
- **A dedicated sequence** is stable forever, unique (unique index), never
  reused, assigned only at first verification, and carries no information
  about the address — only the order in which members verified relative to
  each other. It cannot be reversed to an email because it was never computed
  from one: it is a counter.

So: **session subject = `id`, never published. Leaderboard pseudonym =
`member_no`, published.** Two values, two jobs.

Existing rows are unverified, so they must *not* receive a member number.
That rules out `add column ... generated always as identity`, which would
backfill every row. Hence the explicit `create sequence if not exists` plus a
nullable column assigned by `nextval` in the verify path.

**Assignment uses `case`, not `coalesce`.**

```sql
member_no = case when s.member_no is null
                 then nextval('waitlist_member_no_seq')
                 else s.member_no end
```

`coalesce` is not guaranteed to skip evaluating a volatile function in its
later arguments, so `coalesce(s.member_no, nextval(...))` can burn a sequence
value on a repeat verification. A gap would be harmless (the ordinal need
only be stable and unique, not gapless), but `case` is specified to
short-circuit, so there is no reason to rely on luck.

**Position is never stored** (Req 11.7). It is derived:

```sql
(select count(*)::int from waitlist_signups s
  where s.verified_at is not null
    and (s.verified_at, s.id) <= (me.verified_at, me.id))
```

The row-value comparison `(verified_at, id) <= (…)` makes ties deterministic
without a second predicate, and the partial index on `(verified_at, id)`
serves it.

**Points are rows, not a column** (Req 11.6). `waitlist_point_events` with a
unique index on `(signup_id, kind)`. A second award type is an insert with a
new `kind`, not a migration. `on conflict (signup_id, kind) do nothing`
infers against a unique **index** — index inference does not require a named
constraint, which is why `create unique index if not exists` is sufficient
and no `alter table add constraint` (not idempotent) is needed.

**Neither rate-limit table stores a second plaintext email** (Req 11.9). The
email axis keys on `signup_id` by foreign key. **The IP axis stores no raw
IP** (Req 11.10): `ip_hash bytea` is `HMAC-SHA256(ip_key, ip_string)`, where
`ip_key` is derived from `WAITLIST_SESSION_SECRET` (see "Keys"). Without the
secret the digest cannot be recomputed, so the column is non-reversible even
with the table in hand.

**Retention.** Both rate-limit tables are append-only and both are read only
inside their window, so stale rows are inert. Pruning is a **user-run**
statement, documented in the handoff and never committed as a script or an
endpoint (Req 18.8, 11.3):

```sql
-- run by the user, at their discretion
delete from waitlist_ip_attempts where created_at < now() - interval '7 days';
delete from waitlist_code_sends  where created_at < now() - interval '30 days';
```

### Driver pitfalls the query layer owns

`count(*)` and `sum(integer)` return Postgres `bigint`, which
`@neondatabase/serverless` hands back as a **JavaScript string**, not a
number. Every aggregate in `queries.server.ts` is therefore cast in SQL —
`count(*)::int`, `coalesce(sum(p.amount), 0)::int` — so the driver yields a
number and no `Number(...)` guesswork lands in the route. `::int` caps at
2^31, which is not a real ceiling for a waitlist; if it ever is, the cast is
the one place to change.

The same rule applies to the one timestamp that crosses into JS as a number:
`extract(epoch from …)` returns `numeric`, another string. `(extract(epoch
from c.expires_at) * 1000)::double precision as expires_at_ms` yields a real
JS number, because `float8` is parsed to a number by the driver's type map
while `numeric` and `int8` are not.

**Two parameterization forms, and when each is used.** The tagged template
(`sql\`… ${v} …\``) allocates a **fresh placeholder per interpolation**, so
interpolating the same value twice yields `$2` and `$3` rather than `$2`
twice. That is harmless but it makes a hand-written `$n` form in this document
misleading, and it is wasteful where a value is genuinely needed twice. For
the two statements that need one value in two positions — both rate-limit
window predicates, which read `($2::timestamptz is null or created_at > $2)`
— `queries.server.ts` uses `sql.query(text, params)` with an explicit array
(verified present: `NeonQueryFunction.query(queryWithPlaceholders: string,
params?: any[])` at `index.d.ts:837`, and `NeonQueryFunctionInTransaction` has
the same method at `:889`, so it works inside `sql.transaction` too). The
`::timestamptz` cast is required either way: with a `null` value Postgres
cannot infer the parameter's type.

Everywhere else the tagged template is used, because it is the house pattern
(`lib/waitlist/db.ts`) and the placeholder count does not matter.

`verified_at` is returned twice, both server-formatted, so no client-side
`Date` exists anywhere in this spec:

```sql
to_char(me.verified_at, 'YYYY-MM-DD') as verified_on,     -- for <time dateTime>
to_char(me.verified_at, 'DD Mon YYYY') as verified_label  -- for display
```

That removes the whole class of locale-drift and hydration-mismatch bugs, and
honours the NFR's "no `new Date()` in render".

## Secrets, keys, and failing closed

### Env vars

Three server variables, two of which `.env.example` already documents
(verified by reading it):

| Variable | Status | Rule |
|---|---|---|
| `RESEND_API_KEY` | already in `.env.example` | required for the waitlist; unset → send-code 503 |
| `WAITLIST_EMAIL_FROM` | already in `.env.example` | defaults to `no-reply@mailing.cantlefinance.xyz` |
| `WAITLIST_SESSION_SECRET` | **the one addition** | `z.string().min(44)`; unset → every session path fails closed |
| `NEXT_PUBLIC_WAITLIST_HOSTNAME` | already in `.env.example` | read by `host.ts` via literal `process.env` |

`.env.example` gains one block, additive, name + empty value + comment:

```
# Signing secret for the waitlist session cookie. 32 random bytes, base64 —
# `openssl rand -base64 32` produces the required 44 characters. Without it,
# verification returns 503 and no session is ever issued (required for the
# waitlist site)
WAITLIST_SESSION_SECRET=
```

44 characters is base64 of 32 bytes, i.e. exactly 256 bits — the minimum Req
20.7 asks for, expressed as a length a human can check by eye.

**These are parsed in a waitlist-owned module, not in `lib/env/server.ts`.**
This is assumption **A5** and the design confirms it: the grant names
`lib/env/server.ts` but **not** `lib/env/schema.ts`, where `serverSchema`
actually lives. Adding a variable needs both files, so taking the grant at
face value would mean editing an ungranted file. Instead
`lib/waitlist/config.server.ts` calls `parseEnv` with a locally-declared zod
schema — the pattern `scripts/migrate-waitlist.mts` and
`lib/analytics/server.ts` already use (both verified). That removes two files
from the shared-file collision surface rather than asking to widen the grant.

```ts
// lib/waitlist/config.server.ts
import "server-only"

const schema = z.object({
  RESEND_API_KEY: z.string().min(1).optional(),
  WAITLIST_EMAIL_FROM: z.string().pipe(z.email()).default("no-reply@mailing.cantlefinance.xyz"),
  WAITLIST_SESSION_SECRET: z.string().min(44).optional(),
})

export interface WaitlistConfig {
  resendApiKey: string | null
  emailFrom: string
  /** Null when WAITLIST_SESSION_SECRET is unset. Never logged. */
  keys: WaitlistKeys | null
}

/** Memoized. Throws only on a *malformed* value, naming the variable. */
export function waitlistConfig(): WaitlistConfig
```

Both secrets are `.optional()` on purpose: a **missing** variable is a
fail-closed condition the routes turn into a 503, not a module-load crash
(Req 22.6, matching `lib/waitlist/db.ts`'s throw-at-call-time contract). A
**malformed** one — a 12-character secret, a non-email sender — throws from
`parseEnv`, which names the failing variable and never echoes its value (Req
22.7). The config is read inside handlers, never at module scope, so
`bun run build` passes with nothing configured.

### Keys: one secret, three domains

```ts
// lib/waitlist/keys.ts — pure, testable
export type KeyDomain = "code" | "session" | "ip"
const SALT = "cantle-waitlist-v1"

/** HKDF-SHA256, 32 bytes, domain-separated by `info`. */
export function deriveKey(secret: string, domain: KeyDomain): Uint8Array
// hkdfSync("sha256", secret, SALT, `cantle:waitlist:${domain}:v1`, 32)
```

Requirement 22.1 fixes the variable list at three, so a second secret is not
available. HKDF gives three independent 32-byte keys from the one secret, so
a code digest cannot be replayed as a session signature and the IP pepper is
not the session key. The `v1` suffixes make a future rotation a version bump
rather than a schema change.

**Exercised end to end this pass**, not just specified: a throwaway bun
script implemented `deriveKey`, `generateCode`, `digestCode`, `codesMatch`,
`signSession`, and `verifySession` exactly as described above and confirmed —
a 44-character secret yields three distinct 32-byte keys; the generated code
matches `/^\d{6}$/`; a digest matches itself and **not** the same code under
a different key; a leading-zero code digests to 32 bytes; the plaintext does
not appear in the digest hex; the session token round-trips; and all five
rejection paths (tampered signature, wrong key, `v2` prefix, two segments,
expired) return `null` while an extra `email` key in the payload is stripped
by the narrowing. The implementer is reproducing a design that has been run,
not inventing one.

### Fail-closed, per path

| Condition | send-code | verify | status | leaderboard |
|---|---|---|---|---|
| `RESEND_API_KEY` unset | **503**, nothing stored, nothing claimed | n/a | n/a | n/a |
| `WAITLIST_SESSION_SECRET` unset | **503** — the code digest and the IP digest are both keyed, so there is no safe way to proceed | **503**, no cookie minted | **401**, every request unauthenticated | unaffected (no identity) |
| `DATABASE_URL` unset | 500 (throws at call time inside `db.ts`) | 500 | 500 | 500 → page shows the honest empty state |

The send-code 503 on a missing *signing* secret is stricter than Req 13.7,
which names only `RESEND_API_KEY`. It follows from the design: storing a code
digest requires the derived code key, so a missing secret would mean either
storing a plaintext code (forbidden, 19.4) or an unkeyed hash (brute-forceable
in milliseconds). There is no development fallback and no "pretend it sent".

## One-time code security

### Generation

```ts
// lib/waitlist/codes.ts — pure, no server-only, fully testable
export const CODE_LENGTH = 6
export const CODE_TTL_MS = 10 * 60 * 1000
export const MAX_VERIFY_ATTEMPTS = 5

/** 6 decimal digits, CSPRNG, uniform over all 10^6 values. */
export function generateCode(): string
// String(randomInt(0, 1_000_000)).padStart(CODE_LENGTH, "0")

export function digestCode(code: string, key: Uint8Array): Uint8Array
export function codesMatch(candidate: Uint8Array, stored: Uint8Array): boolean
export function isExpired(expiresAtMs: number, nowMs: number): boolean
export function isBurned(attempts: number): boolean
```

`node:crypto.randomInt(0, 1_000_000)` is a CSPRNG with internal rejection
sampling, so there is **no modulo bias** and all 10^6 values are reachable —
including `000000` through `000999`, which `padStart` preserves as the full
6-character string and which are stored and compared as strings, never as
integers (Req 19.3). `Math.random()` appears nowhere. **Verified under bun**:
`randomInt(0, 1e6)` returned a value that padded to six digits.

### Why HMAC and not a bare hash

A 6-digit code has 10^6 possible values. A bare `sha256(code)` column is a
rainbow table a laptop builds in under a second, so a database leak would
hand over every live code. `HMAC-SHA256(code_key, code)` cannot be enumerated
without the key, and the key lives only in `WAITLIST_SESSION_SECRET` — never
in the database. bcrypt or argon2 would also work, but both are new
dependencies and the grant allows exactly one (`resend`). Keyed HMAC gets the
property that matters here for free, out of `node:crypto`.

The plaintext code exists in exactly two places: a local variable inside the
send-code request, and the email body. It is never written to the database, a
log line, an analytics property, a response body, or a committed fixture
(Req 19.4). `codes.test.ts` generates its own codes at run time; no fixture
file contains one.

### Comparison

`codesMatch` wraps `timingSafeEqual`. Both inputs are 32-byte HMAC digests by
construction, so the equal-length precondition cannot be violated by user
input — a 3-digit or 300-digit candidate still digests to 32 bytes. A length
guard precedes the call anyway, returning `false` rather than letting
`timingSafeEqual` throw. **Verified under bun**: `timingSafeEqual` on two
32-byte digests returns `true`.

**The comparison happens in the route, not in SQL.** `bytea = bytea` in
Postgres is not constant-time and the plaintext is not in the database to
compare against. So the verify path reads the candidate row, compares in
Node, and then writes with a separate guarded statement. Requirement 19.5
forces this shape; the design states it rather than leaving a reviewer to
wonder why there is no single-statement verify.

### Expiry, attempts, burn, single use

- **Expiry** is `expires_at` on the row, set at issue to `now() +
  make_interval(secs => CODE_TTL_MS / 1000)` by the **Postgres** clock. The
  client never supplies a timestamp. The verify route decides expiry with the
  pure `isExpired(expiresAtMs, nowMs)`, reading `expires_at_ms` off the
  candidate row and `Date.now()` as `nowMs` — which in a route handler *is* a
  server clock, satisfying Req 19.7. `nowMs` is a parameter so tests drive the
  clock without faking it.
- **Attempts** increment on every failed verify. At `MAX_VERIFY_ATTEMPTS`
  (5) the row's `burned_at` is set and every later attempt returns `locked`,
  even with the right digits. **The increment and the burn are one
  statement** — see the verify route below. Two statements would let two
  concurrent failing attempts both read `attempts = 4` and fire the burn twice
  or not at all; it is the one concurrency case a `where … is null` guard does
  not close, so it is closed by doing both writes in a single `update`.
- **Single use**: a successful verify sets `consumed_at`. The write is
  guarded — `where id = $1 and consumed_at is null and burned_at is null and
  expires_at > now()` — and `returning signup_id`. Zero rows returned means a
  concurrent request got there first, which the route reports as `invalid`.
  That guard, not a transaction, is what makes double-consumption impossible
  on the HTTP driver. It also re-checks expiry **in Postgres**, against the
  same clock that set `expires_at`, so the route's `Date.now()` comparison is
  a label for the caller and never the authority.
- **At most one live code per signup** (Req 19.9): issuing supersedes. The
  issue batch is `sql.transaction([burnOutstanding, insertNew])`, where
  `burnOutstanding` is
  `update waitlist_codes set burned_at = now() where signup_id = $1 and
  consumed_at is null and burned_at is null`.

**The two clocks, and why the split is safe.** `expires_at` is written and
re-checked by Postgres; the route's `expired` *label* is decided by Node. On
Vercel + Neon both are NTP-synced and the skew is milliseconds against a
10-minute TTL. The two directions of a hypothetical skew are both benign and
both stated in "Edge cases": a Node clock running ahead returns `expired`
before the consume is attempted, so nothing inconsistent is observable; a
Node clock running behind proceeds to the consume, whose SQL guard rejects it,
and the caller sees `invalid` instead of `expired` — a wrong label on a code
that is dead either way. No path lets an expired code verify.

## Session design

### Token format

```
v1.<base64url(payload JSON)>.<base64url(HMAC-SHA256(session_key, "v1." + payload))>
```

```ts
// lib/waitlist/session.ts — pure, testable
export interface SessionPayload {
  /** waitlist_signups.id. Never an email, never an ordinal. */
  sub: number
  /** Unix seconds. */
  exp: number
}
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000

export function signSession(payload: SessionPayload, key: Uint8Array): string
/** Null on any failure: bad version, bad shape, bad signature, expired. */
export function verifySession(token: string, key: Uint8Array, nowMs: number): SessionPayload | null
```

Signed, not encrypted — the payload holds no secret and no email (Req 20.5),
so encryption would add a failure mode and buy nothing. `verifySession`
returns `null`, never throws, and never distinguishes *why* it failed, so a
caller cannot be made to leak the reason. It rejects on: a version prefix
that is not `v1`, a part count other than three, base64 that does not decode,
JSON that does not parse, a payload failing the zod shape, a signature
mismatch (`timingSafeEqual` over two 32-byte digests), or `exp * 1000 <=
nowMs`. Signature verification is constant-time (Req 20.4); `nowMs` is
injected so expiry is testable without a clock stub.

### Cookie

```ts
// lib/waitlist/session.server.ts
export const SESSION_COOKIE = "cantle_wl_session"

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
  maxAge: SESSION_TTL_MS / 1000,
  // No `domain`: the cookie stays scoped to the host that set it (Req 20.3).
} as const

/** Reads and verifies in one step. Null when absent, invalid, or expired. */
export async function readSession(): Promise<SessionPayload | null>
```

`path: "/"`, not `/join`, and that is forced rather than chosen: the page
lives at `/join/status` but the fetches go to `/api/waitlist/status`, which
is a *sibling* path. A cookie scoped to `/join` would never be sent to the
API route. `"/"` is the narrowest path that covers both.

`secure: true` is unconditional. Browsers treat `http://localhost` as a
secure context and do store `Secure` cookies there, so local development
works without a conditional — and a conditional is exactly the kind of
"development fallback" the fail-closed NFR rules out.

Writing: the verify route builds `NextResponse.json(body, { status: 200 })`
and calls `res.cookies.set(SESSION_COOKIE, token, SESSION_COOKIE_OPTIONS)`
(`NextResponse.cookies.set(name, value)` — confirmed in
`next-response.md`). Reading: `cookies()` from `next/headers`, awaited — it
is async in this version (`cookies.md`), and reading it opts the route and
the status page into dynamic rendering, which is intended.

### How status and leaderboard identify a member

**Status**: from the cookie and nothing else. The route reads no email, no
member id, no ordinal, from the query string, the body, or any header. There
is no parameter it *could* read — the handler never touches
`request.nextUrl.searchParams` and the schema for this route is "no input".
Changing a number in a URL cannot walk the list because there is no number in
any URL.

**Leaderboard**: it identifies nobody. It takes no parameters at all — no
limit, offset, page, cursor, or sort (Req 16.2) — and returns the top
`LEADERBOARD_LIMIT` rows by a fixed order. It does not read the cookie,
because the leaderboard is public data and reading a credential it does not
need would be gratuitous.

### CSRF posture, stated

Both POST routes require `content-type: application/json` and return 400
without reading the body otherwise. A cross-origin HTML form cannot send that
content type without a preflight, and a cross-origin `fetch` that sets it
triggers a preflight that no route answers. Combined with `sameSite: "lax"`
— which withholds the cookie from cross-site POSTs entirely — that is the
whole CSRF story, and it is deliberate rather than implied (Req 20.10). No
CSRF token is introduced: send-code is unauthenticated (a token would protect
nothing), and verify's only effect for an attacker who could forge it would
be to log a victim into the victim's own account.

No route sets a CORS header, so no cross-origin page can read a response body
even when the browser sends the request.

## Rate limiting, two axes

```ts
// lib/waitlist/rate-limit.ts — pure, testable
export const MAX_CODES_PER_EMAIL = 3
/** Rolling window. Set to null for a lifetime cap — the A2 escape hatch. */
export const EMAIL_WINDOW_MS: number | null = 24 * 60 * 60 * 1000

export const MAX_ATTEMPTS_PER_IP = 10
export const IP_WINDOW_MS = 60 * 60 * 1000

export const SHARED_IP_BUCKET = "unknown"

export function windowStart(nowMs: number, windowMs: number | null): Date | null
/** `count` is always a count of PRIOR events, never including this request. */
export function isOverCap(count: number, cap: number): boolean   // count >= cap
/** x-vercel-forwarded-for → x-real-ip → x-forwarded-for (RIGHTMOST) → bucket. */
export function clientIpKey(headers: Headers): string
```

**Which axis calls which.** The IP axis calls `isOverCap` in the route, on the
count its batch returned. The email axis does **not**: its cap is enforced
inside SQL as `(select count(*) …) < $3`, the exact negation of `isOverCap`,
because a guarded write is the only way to close the race (below).
`MAX_CODES_PER_EMAIL` and `EMAIL_WINDOW_MS` are still the single source — they
are bound as `$3` and `$2` — and `isOverCap`'s boundary test still pins the
convention both axes share. One predicate, two enforcement points, stated so
the duplication is deliberate rather than discovered.

**The A2 reading is confirmed: 3 sends per email per rolling 24 hours.** A
literal lifetime cap of 3 contradicts the mandated returning-member flow (Req
10.1) — a member who comes back a fourth time would be permanently locked out
of their own status page with no recovery path, because the "Have an access
code?" affordance is UI-only and cannot let them in. The window is therefore
the reading, and `EMAIL_WINDOW_MS` is typed `number | null` with `null`
meaning "no window, count every send ever". Flipping to a lifetime cap is a
**one-constant change** with no other edit: `windowStart` returns `null` and
the query drops its `created_at >` predicate. No escalation is needed; if the
user wants the literal reading, the constant is where it lives.

### The counted window, stated once for both axes

**Neither axis counts the request under evaluation.** Both count *prior*
events only, so `isOverCap(count, cap) === count >= cap` means the same thing
on both: with `cap = 3` and 2 prior rows the 3rd is allowed; with 3 prior rows
the 4th is refused. `MAX_CODES_PER_EMAIL = 3` therefore permits exactly 3
sends per window and `MAX_ATTEMPTS_PER_IP = 10` permits exactly 10 attempts
per hour. One sentence, one convention, and the boundary test over the pure
function is a real test of the composed behaviour rather than of an isolated
predicate.

That uniformity is the reason the IP batch counts **before** it inserts. An
earlier draft ordered it `[insertIpAttempt, countIpWindow, …]`, which — the
statements being an ordered batch in one transaction — made `countIpWindow`
include the current request and silently turned a cap of 10 into a cap of 9,
while the email axis (whose row is written later, after Resend accepts) kept
the exclusive semantics. Two axes, one `isOverCap`, two meanings. Fixed by
ordering, not by renaming the constant.

### Email axis — a guarded reservation, not read-then-act

Counting and then deciding in the route is a race: two requests for the same
address interleaving between the count and the insert both read 2, both pass,
and four mails go out against a cap of three. This is the axis that protects
the Resend bill and a stranger's inbox (Req 18.1/18.2), so it does not get to
be the one place correctness rests on timing.

The cap is enforced by a **guarded insert inside a batch that holds a row
lock**, as `sql.transaction([lockSignup, reserveSend])`:

```sql
-- 1. Serializes every concurrent send-code for this one address. The lock is
--    held for the batch's transaction, so statement 2 below cannot interleave
--    with another request's statement 2.
select id from waitlist_signups where id = $1 for update;
```

```sql
-- 2. Reserve a send. Zero rows returned === the cap is reached === 429.
--    sql.query(text, params) so the window bound appears once as $2.
insert into waitlist_code_sends (signup_id)
select $1::bigint
 where (select count(*) from waitlist_code_sends
         where signup_id = $1
           and ($2::timestamptz is null or created_at > $2)) < $3
returning id
```

The row lock is load-bearing and the guarded insert alone is not enough:
under the default `READ COMMITTED` isolation two concurrent guarded inserts
can both take a snapshot that misses the other's uncommitted row and both
succeed. With the lock, the second transaction blocks on statement 1, and
when it proceeds its statement-2 `count(*)` takes a **fresh** statement
snapshot (which `READ COMMITTED` guarantees) that now includes the committed
competitor. `select … for update` was chosen over
`isolationLevel: "Serializable"` (which the driver does support —
`HTTPTransactionOptions.isolationLevel` at `index.d.ts:476`) because
serialization failures arrive as a `40001` error that something has to catch
and retry, and the HTTP driver gives no retry loop. A single row lock, taken
in one consistent order by every caller, deadlocks with nothing.

**Reserve, then release on failure.** Req 18.6 says the email counter
increments only on a successful hand-off to Resend. The reservation is taken
*before* the Resend call, so the window cannot be exceeded; if Resend then
fails, the route deletes the reservation by id (`delete from
waitlist_code_sends where id = $1`) and returns 502. The quota is restored and
the race stays closed — 18.6 is satisfied in effect rather than by ordering.
If the compensating delete itself fails, the visitor has lost one of three
sends to a provider outage: logged (`name` + `message`), bounded at one row,
and the conservative direction. Stated rather than hidden.

### IP axis

A row is inserted on **every attempt**, including the one that trips the cap,
so retry-looping stays capped and the window does not drain while an attacker
hammers it. The batch is `sql.transaction([countIpWindow, insertIpAttempt])`
— count first, per the convention above. 10 per hour is sized to stop one
source cycling addresses while leaving a shared office NAT room for a handful
of real signups.

The IP axis gets **no row lock**. A burst that slips one or two extra attempts
past a cap of 10 costs nothing: the email axis still caps every individual
address at 3, so the expensive resource is protected by the locked axis, and
paying for a lock on a hashed bucket shared by a whole NAT would be the wrong
trade. Stated so the asymmetry reads as a decision.

### IP derivation — which header is trusted, and why

`request.ip` was removed in Next 15 (confirmed in `next-request.md`'s version
history: "`v15.0.0` — `ip` and `geo` removed"), so the IP must come from a
header, and *which* header is a security decision rather than a detail.

**This deployment is Vercel** — `seeker/vercel.json` exists and pins
`regions: ["iad1"]` (read this pass). `clientIpKey` therefore reads, in order:

1. **`x-vercel-forwarded-for`** — set by the platform edge, which overwrites
   any caller-supplied value. This is the trusted source Req 18.5 names.
2. **`x-real-ip`** — also platform-set, single-valued.
3. **`x-forwarded-for`, read from the RIGHTMOST entry** — the header is
   append-style, so a caller-supplied value sits *leftmost* and the
   platform's own entry is appended last. Reading the right is what makes
   this fallback non-spoofable.
4. **`SHARED_IP_BUCKET`** (`"unknown"`) — one shared bucket when nothing
   usable is present. Conservative, never unlimited (Req 18.5).

**Reading `x-forwarded-for` leftmost was the previous draft's choice and it
was wrong.** A caller can prepend whatever it likes, so an attacker rotates
one header value per request and the axis whose entire purpose is stopping
one source cycling addresses enforces nothing.

**What is verified and what is relied on.** Verified here: `vercel.json`
exists, so the deployment target is Vercel; `request.ip` is gone. *Relied on
from Vercel's platform documentation, not verifiable from this repository:*
that `x-vercel-forwarded-for` is set by the edge and not passthrough. If that
ever stops holding, or the app moves to a host that does not set it, the IP
axis degrades to **best-effort** and the email axis is the real limit — which
is already true by design, since the email axis is the locked one. The
handoff says so explicitly so nobody mistakes the IP axis for a hard
guarantee.

The derived string is HMAC'd with the `ip` key before it touches the database
(Req 11.10), so the column is non-reversible even with the table in hand.

Both limits live in Postgres. In-memory is not an option: this deployment is
serverless and process memory does not survive between invocations, so an
in-memory limiter is not a limiter. No endpoint resets either counter
(Req 18.8); the prune statements are user-run.

Verify attempts are capped separately, per code, by
`MAX_VERIFY_ATTEMPTS` — unrelated to the send caps.

## Points

```ts
// lib/waitlist/points.ts — pure, testable, NO server-only.
// The single declaration of both award constants.
export const POINT_KIND_EMAIL_VERIFIED = "email_verified"
export const POINTS_EMAIL_VERIFIED = 100

export function sumPoints(events: { amount: number }[]): number  // 0 for []
```

**The dependency runs one way: `queries.server.ts` imports the constants from
`points.ts`, never the reverse.** `points.ts` is pure and `points.test.ts`
loads it; `queries.server.ts` carries `server-only`, which under bun is a bare
`throw` on import (verified), so a test that reached for it would fail at
import time and take `bun test` down with it (Req 28.2). Declaring the kind
string in the pure module and **binding it as a parameter** is what keeps the
constant testable and the SQL honest at the same time:

```sql
insert into waitlist_point_events (signup_id, kind, amount)
values ($1, $2, $3)
on conflict (signup_id, kind) do nothing
```

`$2` is `POINT_KIND_EMAIL_VERIFIED` and `$3` is `POINTS_EMAIL_VERIFIED`, both
imported from `points.ts`. **No SQL literal `'email_verified'` appears
anywhere in this design** — that literal is exactly how a rename drifts from
the schema, and parameterizing it means a rename is a typecheck away from
either succeeding everywhere or failing loudly.

A repeat verification is a no-op, not an error, and exactly one
verification award exists per member forever (Req 12.4). Nothing awards
points on send-code, on an unverified signup, or on a failed verify. There is
no sharing, streak, or check-in award (Req 3.5), and **no referral mechanic
of any kind** anywhere in this spec — no column, no field, no stat, no event
property (Req 3.1).

Totals are computed at read time with `coalesce(sum(amount), 0)::int`, so a
member with no events reads **0**, not null or blank (Req 12.6). No
denormalized total is stored.

## The four API routes

Shared shape, matching `app/api/waitlist/route.ts` exactly: a module-level
`const ROUTE = "api/waitlist/<name>"`, a private `handler(req: Request)`, and
`export const POST = withServerMetrics(ROUTE, handler)`. A `reply()` helper
builds every response so no branch can invent a body shape.

The new routes import `withServerMetrics` from `@/lib/analytics/server`,
which transitively imports `lib/solana/connection.server.ts` and therefore
`serverEnv`. That coupling is **pre-existing and identical** to the route
that already ships — `app/api/waitlist/route.ts` has the same import — so
these routes add no new module-load dependency. Requirement 13.11 mandates
the wrapper; this design does not try to fix an unowned module.

Both GET routes carry `export const dynamic = "force-dynamic"` **and** the
same wrapper as the POST routes: `export const GET = withServerMetrics(ROUTE,
handler)`. The wrapper is not optional on a GET — Req 13.11's pattern is the
house pattern for every route in this spec, and `withServerMetrics` is what
emits `server_fn_invoked` and drains the RPC meter. Stated because showing
only the POST export left it to be inferred.

The default for GET handlers flipped from static to dynamic in 15.0.0-RC and
Cache Components would change the calculus again; one explicit line removes
the question for a route that must never be cached.

### `POST /api/waitlist/send-code`

Request: `{ email: string, website?: string }`. `website` is the honeypot,
the same field name `components/waitlist-form.tsx` already uses, so a bot
that learned the old form sees a familiar trap.

Validation (`lib/waitlist/api.ts`): `email` is
`z.string().trim().toLowerCase().pipe(z.email().max(254))` — character for
character the rule in `lib/waitlist/schema.ts`, asserted equal by test;
`website` is `z.string().max(200).optional()`.

Response: `{ ok: boolean }`. The status code carries the reason.

The **Event** column makes the analytics mapping exhaustive by construction:
every row emits exactly one `waitlist_code_requested`, or states that it
emits nothing and why. Every `outcome` member of the EventMap entry has a call
site here, and no branch is left without one.

| Condition | Status | Body | Event | Logged | Notes |
|---|---|---|---|---|---|
| `content-type` not JSON | 400 | `{ ok: false }` | `outcome: "invalid"` | no | body never read |
| body not JSON, or schema fails | 400 | `{ ok: false }` | `outcome: "invalid"` | no | generic; no field names |
| honeypot non-empty | **200** | `{ ok: true }` | **none** | no | stores nothing, sends nothing, *and emits nothing* — see below |
| either secret unset | 503 | `{ ok: false }` | `outcome: "unavailable"` | warn, name only | never claims a send |
| either cap exhausted | 429 | `{ ok: false }` | `outcome: "rate_limited"` | no | **no remaining count, no membership hint** |
| Resend rejects | 502 | `{ ok: false }` | `outcome: "error"` | `error.name` + `error.message` | reservation deleted; quota **not** consumed |
| database error | 500 | `{ ok: false }` | `outcome: "error"` | `error.name` + `error.message` | |
| success | 200 | `{ ok: true }` | `outcome: "sent"` | no | |

**The honeypot branch emits nothing, deliberately.** It is the one row whose
response is a lie — a bot gets a 200 it did not earn — and emitting
`outcome: "invalid"` there would mix bot traffic into the funnel's invalid
bucket, making the one metric that measures *human* typos useless. A bot that
learns the trap could also inflate any counter it is wired to. Nothing is
stored, nothing is sent, nothing is counted.

Order of operations, and it is **structurally identical for a new address, an
unverified signup, and an already-verified member** (Req 10.3) — no branch
skips work, so there is no timing side channel:

1. Content-type, JSON parse, schema. Honeypot → fake success, no event.
2. `waitlistConfig()`; missing secret → 503.
3. Upsert the signup and get its id in one statement:
   `insert into waitlist_signups (email) values ($1) on conflict (email) do
   update set email = excluded.email returning id`. The no-op `do update` is
   what makes the row's id available for both a new and an existing address
   in a single round trip; `do nothing` returns zero rows for a duplicate.
   `created_at` and `verified_at` are untouched. (See "Which insert the
   'on conflict do nothing' NFR binds" for why this one differs.)
4. **IP axis:** `sql.transaction([countIpWindow, insertIpAttempt])` — count
   first, so the window holds prior attempts only; the row is written on
   every attempt either way. `isOverCap(ipCount, MAX_ATTEMPTS_PER_IP)` → 429.
5. **Email axis:** `sql.transaction([lockSignup, reserveSend])`. Zero rows
   from `reserveSend` → 429. One row → keep its `id` as `reservationId`.
   Both 429s capture `{ outcome: "rate_limited" }`.
6. `generateCode()`, `digestCode(code, keys.code)`,
   `sql.transaction([burnOutstanding, insertCode])`.
7. `sendVerificationCode({ to, code, from }, resendSender(apiKey))`. On
   failure: `delete from waitlist_code_sends where id = $1` with
   `reservationId`, then 502 and `{ outcome: "error" }`. The code row stays
   but nobody holds it, and the next successful send supersedes it.
8. Return 200 and capture `{ outcome: "sent" }`. The reservation written at
   step 5 is now the send record; there is no second insert.

No response body, header, or log line from this route contains an email
address (Req 13.10). The 429 body is byte-identical to the 400 and 500
bodies — only the status differs — so a caller learns nothing about whether
an address is on the list.

### `POST /api/waitlist/verify`

Request: `{ email: string, code: string }` — both in the JSON body, never in
a URL, a query string, or a GET (Req 14.1). `code` is
`z.string().trim().regex(/^\d{6}$/)`.

Response: `{ ok: boolean, reason: VerifyReason }` with a closed enum:

```ts
export type VerifyReason =
  | "ok"
  | "invalid"          // wrong code OR no outstanding code — indistinguishable
  | "expired"
  | "locked"           // attempts exhausted, code burned
  | "invalid_format"   // 400 only
  | "unavailable"      // 503 only
```

Collapsing *wrong code* and *no outstanding code* into one `invalid` is the
load-bearing part: it is what stops a caller probing whether a code is live
for an address they do not own. `expired` and `locked` are distinct because
both are states the legitimate holder of a code needs told apart, and neither
reveals anything about an address the caller has not already named.

| Condition | Status | `reason` | Event | Side effects |
|---|---|---|---|---|
| content-type / JSON / schema fails | 400 | `invalid_format` | `waitlist_verify_failed { reason: "invalid_format" }` | none |
| signing secret unset | 503 | `unavailable` | `waitlist_verify_failed { reason: "unavailable" }` | **no cookie minted** |
| no unconsumed code for that email | 401 | `invalid` | `waitlist_verify_failed { reason: "invalid" }` | none |
| newest unconsumed code is burned | 401 | `locked` | `waitlist_verify_failed { reason: "locked" }` | none |
| `isExpired(expires_at_ms, Date.now())` | 401 | `expired` | `waitlist_verify_failed { reason: "expired" }` | none; no attempt consumed |
| digest mismatch, write did **not** burn | 401 | `invalid` | `waitlist_verify_failed { reason: "invalid" }` | attempts += 1 |
| digest mismatch, write **did** burn | 401 | `locked` | `waitlist_verify_failed { reason: "locked" }` | attempts += 1 **and** `burned_at` set, one statement |
| guarded consume returns 0 rows | 401 | `invalid` | `waitlist_verify_failed { reason: "invalid" }` | none (lost a race) |
| match | 200 | `ok` | `waitlist_code_verified { first_verification }` | consume, verify, assign `member_no`, award points, set cookie |
| database error | 500 | `invalid` | `waitlist_verify_failed { reason: "invalid" }` | logged, name + message only |

**Every non-200 path emits `waitlist_verify_failed` carrying the same `reason`
the body carries**, so the event stream and the response can never disagree,
and the 200 path emits `waitlist_code_verified` with the `first_verification`
flag statement 3 already returns. No extra query is needed for either.

#### The candidate lookup

One statement does the email → signup → newest-code resolution, and its
liveness predicate is **`consumed_at is null` only**:

```sql
select c.id,
       c.code_hash,
       c.attempts,
       (c.burned_at is not null)                                  as burned,
       (extract(epoch from c.expires_at) * 1000)::double precision as expires_at_ms
  from waitlist_codes c
  join waitlist_signups s on s.id = c.signup_id
 where s.email = $1
   and c.consumed_at is null
 order by c.created_at desc
 limit 1
```

**Dropping `burned_at is null` from this predicate is the whole point.** The
schema's liveness notion elsewhere is "unconsumed *and* unburned", and a
lookup built on that cannot see a burned row — which would make the `locked`
branch unreachable and return `invalid` for a burned code, breaking Req 14.6
and contradicting this route's own status table. The lookup sees burned rows
and the route decides. `waitlist_codes_unconsumed_idx` is indexed on exactly
this predicate so the ordering and the limit are served by the index.

Zero rows means *no unconsumed code exists for that address* — which covers
both "that address has never requested one" and "the last one was already
used". Both collapse to `invalid`, which is what stops a caller probing
whether a code is outstanding for an address they do not own.

#### The attempt write — one statement, increment and burn together

```sql
update waitlist_codes
   set attempts = attempts + 1,
       burned_at = case when attempts + 1 >= $2 then now() else burned_at end
 where id = $1
   and consumed_at is null
returning attempts, (burned_at is not null) as burned
```

`$2` is `MAX_VERIFY_ATTEMPTS`. In an `update`, every expression on the right
of `set` reads the **old** row, so both `attempts + 1` occurrences mean the
same thing; `returning` reports the **new** row, so `burned` tells the route
whether *this* attempt was the one that burned it. Two concurrent failing
attempts cannot both read `attempts = 4`, because each `update` re-reads the
row under its own row lock — which is why this is one statement and not an
increment followed by a conditional burn.

#### Ordered precedence — exactly one branch fires

Evaluated top to bottom; the first match returns:

1. **Zero rows** from the lookup → `invalid`.
2. **`burned`** → `locked`. No write: the row is already terminal.
3. **`isExpired(expires_at_ms, Date.now())`** → `expired`. No write: an
   expired code can never verify, so spending an attempt on it would only
   let an attacker exhaust a legitimate holder's attempts.
4. **`codesMatch(digestCode(candidate, keys.code), row.code_hash)` is false**
   → run the attempt write above; `burned` in its `returning` → `locked`,
   otherwise `invalid`.
5. **Match** → the success path below. If its guarded consume returns zero
   rows, a concurrent request won the race → `invalid`.

`burned` is checked before `expired` so a code that is both reports the
terminal state rather than the recoverable-sounding one. Both tell the visitor
to request a new code, so the user-visible difference is nil; the ordering is
fixed here only so two implementations cannot differ.

#### The success path, in four statements

1. `update waitlist_codes set consumed_at = now() where id = $1 and
   consumed_at is null and burned_at is null and expires_at > now()
   returning signup_id` — the atomic guard, `$1` being the `c.id` the lookup
   returned. This is also the authoritative expiry check, in Postgres.
2. ```sql
   with before as (select id, verified_at from waitlist_signups where id = $1)
   update waitlist_signups s
      set verified_at = coalesce(s.verified_at, now()),
          member_no   = case when s.member_no is null
                             then nextval('waitlist_member_no_seq')
                             else s.member_no end
     from before b
    where s.id = b.id
   returning s.member_no, (b.verified_at is null) as first_verification
   ```
   `verified_at` is set on **first** verification only, so a returning
   member's original date survives (Req 14.3). `verified_at` and `member_no`
   are written in this one statement, which is the invariant the leaderboard
   relies on: a verified row always has an ordinal.
3. The idempotent points insert, with the kind and amount bound as parameters
   from `lib/waitlist/points.ts`.
4. `signSession({ sub, exp }, keys.session)` → `res.cookies.set(...)`, and
   `captureServer("waitlist_code_verified", { first_verification })` using the
   flag statement 2 returned.

Re-verifying an already-verified email succeeds, issues a fresh session, and
awards no second points entry (Req 10.4, 12.4).

No response body or log line carries an email address or the code (Req 14.9).
The lookup takes the email as a bound parameter and returns no column derived
from it.

### `GET /api/waitlist/status`

No input. Identity comes from `readSession()` alone.

| Condition | Status | Body |
|---|---|---|
| cookie absent / malformed / expired / bad signature | 401 | `{ ok: false }` |
| signing secret unset | 401 | `{ ok: false }` |
| session valid but the subject is not a member | 401 | `{ ok: false }` |
| ok | 200 | `StatusResponse` |
| database error | 500 | `{ ok: false }` |

```ts
export interface StatusResponse {
  position: number
  member_count: number
  points: number
  verified_on: string     // "2026-03-12", for <time dateTime>
  verified_label: string  // "12 Mar 2026", server-formatted
}
```

Every 401 is the same generic body, so nothing hints at whether a member id
exists. The response carries no email and no other member's data. One query:

```sql
with me as (
  select id, verified_at from waitlist_signups
   where id = $1 and verified_at is not null
)
select
  (select count(*)::int from waitlist_signups s
    where s.verified_at is not null
      and (s.verified_at, s.id) <= (me.verified_at, me.id))          as position,
  (select count(*)::int from waitlist_signups s
    where s.verified_at is not null)                                  as member_count,
  coalesce((select sum(p.amount) from waitlist_point_events p
             where p.signup_id = me.id), 0)::int                      as points,
  to_char(me.verified_at, 'YYYY-MM-DD')                               as verified_on,
  to_char(me.verified_at, 'DD Mon YYYY')                              as verified_label
from me
```

Zero rows → 401. Position and the point total are derived in SQL, not by
fetching rows and summing in JS (the "one query per view" NFR).

`member_no` is **not** returned. Highlighting "you" on the leaderboard would
link the published pseudonym to the session, which is the one thing the
two-value split in "Why these shapes" exists to prevent.

### `GET /api/waitlist/leaderboard`

No input, no cookie, no parameters.

```ts
export const LEADERBOARD_LIMIT = 25

export interface LeaderboardRow { rank: number; member: string; points: number }
export interface LeaderboardResponse {
  rows: LeaderboardRow[]
  member_count: number
}
```

```sql
select s.member_no,
       coalesce(sum(p.amount), 0)::int as points,
       (count(*) over ())::int         as member_count
  from waitlist_signups s
  left join waitlist_point_events p on p.signup_id = s.id
 where s.verified_at is not null
   and s.member_no is not null
 group by s.id, s.member_no, s.verified_at
 order by coalesce(sum(p.amount), 0) desc, s.verified_at asc, s.member_no asc
 limit $1
```

One round trip. `count(*) over ()` is evaluated after `GROUP BY` but **before
`LIMIT`**, so it is the total member count, not the page size — which is why
the heading's range and total come from one source (Req 16.4). The
parentheses in `(count(*) over ())::int` are required: `::` cannot be applied
to an aggregate before its `over` clause, so `count(*)::int over ()` is a
syntax error rather than a silent misparse.

**`and s.member_no is not null` is belt-and-braces, and cheap.** The verify
path writes `verified_at` and `member_no` in one statement, so a verified row
without an ordinal cannot exist. But `member_no` is a nullable column and
`memberLabel(memberNo: number)` would render `"Member null"` if that
invariant were ever broken by a hand-run `update`. The predicate makes the
table omit such a row instead of publishing a nonsense pseudonym — the
type cannot encode the invariant, so the query enforces it.

Ordering is points desc, then `verified_at` asc (Req 9.5 exactly), then
`member_no` asc. The third key is a strict refinement: it only ever decides
rows the first two leave tied, which with a timestamp is vanishingly rare but
not impossible, and without it the same data could render in two orders.

The route returns no email, no masked email, no email hash, and **no
timestamp at all** — `verified_at` orders the query but is never serialized
(Req 16.3). Only members appear; `where verified_at is not null` is the whole
filter (Req 9.7). On a database error it returns 500 with name+message
logging, and the panel renders the honest empty state rather than a broken
table (Req 16.6).

### The pseudonym, and the serializer that cannot emit an email

```ts
// lib/waitlist/leaderboard.ts — pure, testable
/** "Member 938". No grouping: an ordinal is an identifier, not a figure. */
export function memberLabel(memberNo: number): string

/** The ONLY function that builds a wire row. Its input type is numbers. */
export function toLeaderboardRow(
  row: { memberNo: number; points: number },
  rank: number
): LeaderboardRow
```

`toLeaderboardRow`'s parameter type admits two numbers and nothing else, so
passing an email is a typecheck error, not a review catch. The returned
object is built key by key — `{ rank, member, points }` — never by spreading
the database row, which is the mistake that would leak a column someone adds
later.

`leaderboard.test.ts` makes that structural, with `fast-check` over arbitrary
`memberNo`/`points` plus a deliberately contaminated input cast through
`unknown`: for every generated row, `JSON.stringify(toLeaderboardRow(...))`
must not match `/@/` and `Object.keys(...)` must equal exactly
`["rank", "member", "points"]`. An added column cannot appear in the output
without failing that test.

## The email module

```
lib/email/verification-code.ts   pure template -> { subject, html, text }
lib/email/send.ts                pure orchestration; takes a SendFn
lib/email/resend.ts              server-only; the ONLY resend.emails.send call
```

```ts
// lib/email/send.ts — no server-only, so bun:test can load it
export type SendFn = (msg: {
  from: string
  to: string
  subject: string
  html: string
  text: string
}) => Promise<{ id: string }>

export type SendResult =
  | { ok: true }
  | { ok: false; kind: "not_configured" | "provider_error"; name?: string; message?: string }

export async function sendVerificationCode(
  args: { to: string; code: string; from: string },
  send: SendFn
): Promise<SendResult>
```

```ts
// lib/email/resend.ts
import "server-only"
import { Resend } from "resend"

/** Throws when apiKey is empty: the module can never silently no-op. */
export function resendSender(apiKey: string): SendFn
```

That split is what makes the module unit-testable with the client stubbed
(Req 17.8): `send.test.ts` passes its own `SendFn` and asserts on the exact
`from`, `subject`, `html`, and `text` the real sender would have received.
**No test imports `lib/email/resend.ts`**, so `resend.emails.send` is
unreachable from `bun test` — which is how hard stop 2 is enforced
mechanically rather than by discipline. `resendSender` is invoked only from
`app/api/waitlist/send-code/route.ts`.

`resend.emails.send` returns `{ data, error }` rather than throwing;
`resendSender` normalizes that — an `error` becomes a thrown `Error`, which
`sendVerificationCode` catches and converts to
`{ ok: false, kind: "provider_error", name, message }`. The route logs
`name` and `message` only, never the object, never the recipient.

`sendVerificationCode` returns `{ ok: false, kind: "not_configured" }` when
handed an empty `from` or an empty code, and the route never reports success
on a non-`ok` result (Req 17.9). It cannot no-op: every path returns a
discriminated result the caller must narrow.

### The template

Sender: `WAITLIST_EMAIL_FROM`, defaulting to
`no-reply@mailing.cantlefinance.xyz` on the domain the user configured.
`onboarding@resend.dev` appears nowhere — it only delivers to the account
owner and so cannot serve a real signup (Req 17.2).

Every send carries **both** `html` and `text` (Req 17.3). The HTML contains a
heading, one line of instruction, the 6-digit code in a tinted panel at
32px with wide letter-spacing, and an expiry line. Structure is a centred
table — the one layout mail clients agree on — with inline styles only.

```
Subject  Your Cantle verification code
Heading  Verify your email
Line     Enter this code on the Cantle waitlist page:
Code     123456            (32px, letter-spacing .25em, tinted panel)
Expiry   This code expires in 10 minutes. If you didn't request it, you can
         ignore this email.
```

The code appears in the body only — never in the subject, a URL, or a link
(Req 17.7). There is no remote font, no remote stylesheet, no remote image,
and no tracking pixel (Req 17.6).

**Literal hex, sanctioned here and nowhere else** (Req 17.5). CSS custom
properties do not survive mail clients, so the template pins the locked
values with a comment naming each token. Only the hexes `design.md`'s palette
table actually states are used:

```
#F7F7F7  --card        →  the OUTER canvas (the <body> behind the card)
#FFFFFF  --background  →  the INNER card surface the content sits on
#0A0A0A  --foreground  →  ALL text
#AA87FA  --primary     →  the accent rule above the heading
#EAE0FF  --accent      →  the code panel, and its 1px edge
```

The first two were transposed in an earlier draft (`--background` annotated as
the card, `--card` as the canvas). Req 17.5 makes the token annotation the
deliverable, so the mapping is stated in render order — outermost first — and
`verification-code.test.ts` asserts that these five and only these five hexes
appear.

**No hex is invented.** `design.md` gives no hex for `border`/`input` ("light
hairline") or for `muted-foreground` ("neutral grey"), so the code panel's
edge uses `#EAE0FF` rather than a made-up hairline, and **every line of text
is `#0A0A0A`** with hierarchy from size and weight rather than an invented
grey. design.md's rule is to raise a missing token, not invent a colour; the
template obeys it by not needing the two it lacks.

Typefaces are system stacks, because Geist would require a remote fetch:
`-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial,
sans-serif` for prose and `ui-monospace, SFMono-Regular, Menlo, Consolas,
monospace` for the code. Stated so nobody "fixes" it by adding a font link.

### How it is verified without sending anything

`verification-code.test.ts` asserts the subject string, that the HTML
contains the code and the literal "10 minutes", that the plain-text part
contains both as well, that neither part contains a URL or an `http` scheme,
and that the only hex literals present are the five pinned above. It then
**renders both parts to `${os.tmpdir()}/cantle-verification-code.html` and
logs the path** for eyeball review (Req 1.4). The file lands outside the
repository, so nothing is committed and nothing needs cleaning up inside the
working tree.

What that does **not** verify, and the handoff must say so: real delivery,
real rendering in actual mail clients, SPF/DKIM alignment on
`mailing.cantlefinance.xyz`, and spam placement. All four need the user.

## The UI

### Surface and theme

The group renders on the **light** surface with no `.dark` wrapper and no
`dark:` variant anywhere — `forcedTheme="light"` on the root provider makes
that automatic (A3). No `next/font` import, no change to `app/layout.tsx`, no
font re-declaration: Geist and Geist Mono arrive from the root layout
(Req 5.3). No theme toggle.

Colour comes from semantic utilities only: `bg-background`,
`text-foreground`, `text-muted-foreground`, `bg-card`, `bg-muted`,
`bg-primary`, `text-primary-foreground`, `bg-accent`,
`text-accent-foreground`, `border-border`, `ring-ring`, `text-destructive`,
and token/opacity composites like `ring-ring/50`. Text on violet is
`text-primary-foreground` (near-black) — white on `#AA87FA` is ~2.8:1 and
fails. `text-muted-foreground` is used as neutral grey only, never as a
violet; violet-on-lavender is `bg-accent text-accent-foreground`.

Radius: `rounded-lg` for buttons, inputs, and cards; `rounded-md` for the
eyebrow chip; `rounded-sm` for inline focus rings on text-weight controls.
Never `rounded-[Npx]`.

Spacing is the 8px scale — `p-4/6/8`, `gap-2/4/6/8`, `py-16`, `py-24`,
`h-14`. Two half-steps are used and both are named: **`py-1`** on the eyebrow
chip, which yields a 24px box, and **`h-9`** on inputs, inherited from
`components/waitlist-form.tsx` so the two waitlist surfaces have the same
input height. Nothing else below 8px appears.

### Component tree

The layout's outermost element carries **`min-h-svh bg-background
text-foreground`**, mirroring `app/(app)/layout.tsx` minus its `.dark` class
(read this pass). Repeating `bg-background` on a full-bleed container is Req
5.5 and the reason is in steering's `design.md`: `<body>` has already painted
the `:root` background, so a group container that does not repeat it is
relying on inheritance it does not own.

```
app/(waitlist)/layout.tsx          <div className="min-h-svh bg-background text-foreground">
  ├─ skip link (first focusable on every page)
  ├─ <header>  CantleLogo + "Cantle" wordmark → MARKETING_URL
  ├─ <main id="main">  {children}
  └─ <footer>  one line + a link to MARKETING_URL

app/(waitlist)/join/page.tsx                    server
  └─ <SplitLayout right={<DotGrid/>}>           sm:grid-cols-2
       └─ <JoinScreens/>                        "use client"
            ├─ step "email" → <EmailStep/>
            │     ├─ <Field label="Email address" .../>
            │     ├─ honeypot (hidden, tabIndex -1)
            │     ├─ Button "Send code"
            │     ├─ <AccessCodeNote/>
            │     └─ <Notice/>
            └─ step "code"  → <CodeStep/>
                  ├─ <Field label="6-digit code" .../>
                  ├─ Button "Verify"
                  ├─ Button "Send another code"   (resend)
                  ├─ Button "Use a different email"
                  └─ <Notice/>

app/(waitlist)/join/status/page.tsx             server · cookie gate
  ├─ <h1>You're on the list.</h1>
  ├─ <StatusPanel/>        "use client" · GET /api/waitlist/status
  │     ├─ <h2>Your position</h2> + <WlNum> + "of N members"
  │     └─ <Stat/> x3  (points · verified · members)
  └─ <LeaderboardPanel/>   "use client" · GET /api/waitlist/leaderboard
        ├─ <h2>Leaderboard</h2> + "Showing 1–25 of 1,204 members"
        └─ <LeaderboardTable rows={...}/>  real <table>
```

`CantleLogo` is imported read-only from
`@/components/marketing/cantle-logo`. Importing is not touching, and Req 2.5
restricts *edits* to that tree, not reads. The coupling is one import line; if
the marketing spec ever moves the file, the fallback is the text wordmark
alone. Brand consistency on a marketable host is worth that line.

Both outbound links take their href from `MARKETING_URL` in
`lib/waitlist/host.ts`, so no component in this group types a hostname.

The waitlist chrome renders **no `<nav>`** — there is nowhere to navigate.
Requirement 26.5's "every `<nav>` carries an `aria-label`" is satisfied
vacuously, which is better than adding an empty landmark to have something to
label.

### Screens 1 and 2 are one route

This answers Open Question 5. `/join` holds both, as a discriminated step
state inside `JoinScreens`:

```ts
type Step =
  | { kind: "email" }
  | { kind: "code"; email: string }
```

Two routes would mean either putting the email in the URL — forbidden outright
(Req 7.10, 21.4) — or carrying it in router state that a reload destroys,
which would force a second code send against a 3-send cap. One route with
client state has neither problem.

Above `sm` (**640px** — Tailwind 4's default `40rem`, and no
`--breakpoint-*` override is declared in `app/globals.css` or shadcn's CSS,
verified) the screen is a two-column split: content left, decoration right.
Below it, a single column with the left column's content first and the
decorative panel hidden entirely (`hidden sm:block`), since it carries no
information.

### Reload behaviour (Open Question 4)

**`sessionStorage`, holding the normalized email and nothing else**, under
the key `seeker:waitlist:email` (the house prefix from `protocols.md`).

The alternative — drop back to screen 1 and rely on the outstanding code
still being valid — fails Req 7.10's "SHALL NOT force a second code send":
the visitor has no way back to the code field except by pressing "Send code"
again, and that is one of only three sends. The "Have an access code?"
affordance cannot rescue them because it is UI-only.

What is stored, exactly: the email string. **Not** the code, not a digest, not
an issue timestamp — the server is the sole authority on expiry (Req 19.7) and
a stored timestamp would invite the client to decide. Screen 2 always shows
the same neutral "codes expire in 10 minutes" line, so it needs no clock.

Cleared on: successful verification (immediately before the redirect),
"Use a different email", and tab close (`sessionStorage`'s own lifetime).
`sessionStorage` is per-tab and dies with it, so a shared machine retains
nothing after the tab closes. The read happens in an effect, not during
render, so SSR and hydration agree.

**Reconciling this with Req 21's title, "Email addresses never leave
Postgres".** They do not. The address lives in Postgres and, for the lifetime
of one browser tab, in that tab's own `sessionStorage` — which is the same
tab the visitor typed it into, is unreadable by any other origin, is never
transmitted anywhere, and dies when the tab closes. Req 21's six acceptance
criteria enumerate the channels that matter — a PostHog property (21.1), a log
line (21.2), a response body (21.3), a URL (21.4), the pseudonym (21.5), a
committed file (21.6) — and `sessionStorage` is none of them. The requirement
is about **transmission and persistence outside the user's control**; this is
neither. Stated explicitly rather than left as a tension a reviewer has to
resolve twice.

### Screen 1 — landing

Left column, in order: an "Early access" eyebrow chip (`bg-accent
text-accent-foreground rounded-md px-2 py-1`), one `<h1>` reading **"Get
early access to Cantle."**, a "Join the waitlist" sub-label, one line of
supporting copy, a labelled email input, the primary CTA **"Send code"**, and
the secondary affordance below it.

Supporting copy, newly written for Cantle:

> We'll email you a 6-digit code to confirm the address is yours. Already
> joined? Use the same email and we'll send a fresh code.

Both facts Req 6.3 requires, in one line.

The input: visible `<label>` bound by `htmlFor`/`id` (via `useId`),
`type="email"`, `autoComplete="email"`, `maxLength={254}`, and a client-side
`sendCodeRequestSchema.safeParse` before any network call, so the same
normalization the server applies gates the request. The honeypot is a
`<div hidden>` wrapper with `tabIndex={-1}` and `autoComplete="off"` —
outside the layout, outside the accessibility tree, off the tab order —
copied in shape from the existing form.

**Pending copy (Req 6.7): the CTA reads "Sending..." while the request is in
flight**, alongside `disabled` and `aria-busy`. The ellipsis is three periods,
not `…`, matching `components/waitlist-form.tsx`'s `"Joining..."` (read this
pass) so the two waitlist surfaces read the same. Screen 2's verify CTA uses
**"Verifying..."** on the same rule.

Response handling, and 6.8 is the security-critical row:

| Response | UI |
|---|---|
| 200 **or 429** | advance to screen 2 with the **same** neutral confirmation line |
| 400 | stay; `aria-invalid` on the input; "Enter a valid email address." in the live region |
| 503 / 500 / 502 / fetch rejects | stay; "Something went wrong. Try again in a minute." It **never** claims a code was sent |

Treating 429 exactly like 200 on this screen is what keeps the landing screen
non-enumerating: a stranger cannot tell a fresh address from one that has
already burned its three sends. The rate-limit message exists in exactly one
place, the resend affordance on screen 2.

### Screen 2 — code entry

One `<h1>`: **"Check your email."** Only one screen is in the DOM at a time,
so the page always has exactly one `h1` and no skipped level.

Neutral line: *"If that address can receive a code, one is on its way. Codes
expire in 10 minutes."* It never says whether the address was already on the
list.

**A single `<input>`, not six boxes.** Six-box OTP inputs are precisely what
breaks paste and keyboard navigation, and Req 7.1/26.10 require both to work.
The field carries a **visible** `<label>` ("6-digit code"),
`inputMode="numeric"`, `autoComplete="one-time-code"`, `maxLength={6}`,
`pattern="[0-9]*"`, and `font-mono tabular-nums` with wide tracking so six
digits read as six digits. A pasted 6-digit string lands in one action
because there is one field to paste into.

Non-digits are stripped on change, and when anything was stripped the live
region announces "Codes are 6 digits." — stripping silently is the thing 7.2
rules out, so the strip is always narrated.

Affordances: **Verify** (disables, `aria-busy`, reads "Verifying..." while in
flight); **Send another code**, which calls send-code again and is the
**only** place a 429 is surfaced as readable text; **Use a different email**,
which returns to screen 1, clears the step state and the `sessionStorage`
key, and does **not** invalidate the outstanding code — it stays valid until
it expires, is used, or is burned (Req 7.7).

The resend affordance shows **no remaining-sends count** (Req 7.6): a count
leaks prior activity on an address the visitor has not yet proven they own.

Resend **success** copy, announced in the live region (Req 7.5):

> A new code is on its way.

It says nothing about which address or how many remain — the same neutral
register as screen 2's standing line.

Resend 429 copy:

> You've requested the maximum number of codes for this address. Try again
> tomorrow, or check your spam folder for the code we already sent.

Verify failures are driven by the closed `reason` enum, one message each:

| `reason` | Message |
|---|---|
| `invalid` | That code isn't right. Check the email we sent, or request a new code. |
| `expired` | That code has expired. Request a new one. |
| `locked` | Too many attempts on that code. Request a new one. |
| `invalid_format` | Enter the 6-digit code from your email. |
| `unavailable` | We can't verify codes right now. Try again shortly. |

`invalid` is deliberately the same message for a wrong code and for no
outstanding code, matching the route's collapsed reason.

On 200: clear the `sessionStorage` key, then `router.push("/join/status")`.
The cookie is already set by the response.

### Screen 3 — status

`app/(waitlist)/join/status/page.tsx` is a **server shell**: it awaits
`readSession()` and, when that is `null`, calls `redirect("/join")` from
`next/navigation`. The `redirect` call sits in the render path, not inside a
`try`/`catch` and not in an un-awaited promise — it works by throwing, and
both of those swallow it.

**The redirect target is `/join`, with no query flag.** An earlier draft sent
a `?from=session` marker and that is removed: `/join` is specified to read no
`searchParams` (see "Prerendering", and the NFR makes it mandatory), so the
flag would have been written by the gate and read by nobody. Req 8.1's
"neutral message" is satisfied by screen 1's standing copy — the eyebrow, the
`<h1>`, and "Already joined? Use the same email and we'll send a fresh code."
already tell a returning visitor with a dead session exactly what to do, and
they say it without a parameter that would hint a session had existed. A
visitor with no valid cookie is never shown another member's data and never
shown an error that reveals whether a member id exists.

**All member data flows through the two GET routes.** The page fetches
nothing itself; `StatusPanel` and `LeaderboardPanel` each call their route.
The alternative — server-rendering the page from `queries.server.ts`
directly — would be one fewer round trip, but it would leave two mandated
routes (Req 15, 16) with no caller in the app, i.e. two public endpoints
nothing exercises. One transport means one place where the shape, the status
codes, and the non-enumerating bodies are defined and tested. The cost is a
pending state on first paint, which both panels render as a skeleton with
`aria-busy`.

The session check happens in both places by design: the page gate gives a
clean redirect instead of a flash of empty cards, and the route's 401 is the
second line of defence if the cookie expires between render and fetch. On a
401 the panel shows "Your session has ended." with a link back to `/join`.

Content: `<h1>`You're on the list.`</h1>`; a card with the label "Your
position", the position as a large `<WlNum>`, and "of N members" where N is
the **member** count — never a signup count, because position ranks verified
members in verification order and a mixed pair ("#3 of 50" where 47 cannot be
ranked) would be incoherent (A4, confirmed). Then a stat row: **Points**,
**Verified** (`<time dateTime={verified_on}>{verified_label}</time>`), and
**Members**. No referral stat exists (Req 3.1). The member's email is
rendered nowhere (Req 8.6).

`page.tsx` sets `robots: { index: false, follow: false }` in its metadata. A
member status page has no business in an index.

### Leaderboard

A real `<table>` with `<caption className="sr-only">Waitlist
leaderboard</caption>`, `<thead>`, `<tbody>`, and three
`<th scope="col">` headers: **Rank**, **Member**, **Points**. A grid of
`<div>`s is not acceptable. The caption is screen-reader-only because the
card's `<h2>` already names the table visually; the element is present so the
table has a real accessible name rather than an `aria-label` bolted on.

Card heading: `Showing <WlNum>1–25</WlNum> of <WlNum>1,204</WlNum> members`,
both figures mono and tabular, both from the one route response.

Rows: `Member 938` from `memberLabel(member_no)`. The whole Member cell
carries `font-mono tabular-nums` — it is a mono-set identifier containing a
numeral, the same treatment `components/marketing/supported-xstocks.tsx`
gives a ticker. The ordinal is **not** grouped (`Member 1204`, not
`Member 1,204`): grouping is for figures, and an identifier is not a figure.
Counts and points are grouped.

Empty state: *"No members yet. Verify your email to be the first on the
board."* — not a zero-filled fake row (Req 9.8). The same state renders on a
500, so a database outage degrades to an honest sentence rather than a broken
table.

`waitlist_leaderboard_viewed` fires once from `LeaderboardPanel` after a
successful load, carrying `rows_shown` only.

### The decorative panel

`components/waitlist/dot-grid.tsx` — inline SVG, **no image asset**,
violet/lavender on white:

- a `<pattern>` tiling one `<circle>` at `fill-primary/40`, ~16px pitch, so
  the DOM holds one circle rather than hundreds;
- one large `<circle className="fill-accent">` behind the grid as a soft
  lavender mass;
- `aria-hidden="true"` **and** `focusable="false"` on the `<svg>`, so it is
  neither announced nor keyboard-reachable (Req 26.7);
- `hidden sm:block` — below the breakpoint it does not render at all.

Everything is deterministic: no `Math.random()` anywhere in render, because a
random value would differ between the server and the client render and break
hydration. "Generative" here means computed geometry, not randomness.

Built from CSS/SVG rather than a Tailwind arbitrary value, because
`bg-[radial-gradient(...)]` is exactly the bracket syntax Req 25.2 bans.
Colour arrives through `fill-primary` / `fill-accent` utilities, so the panel
holds no hex.

### "Have an access code? →" — the one sanctioned placeholder

Label, verbatim and including the arrow: **`Have an access code? →`**. The
arrow is a literal `→` in the text node, not an icon and not a
pseudo-element, so it is part of the accessible name exactly as Req 6.2
specifies.

Rendered as a `<button type="button">` styled as a text link (underlined,
`rounded-sm`, `focus-visible:ring-3 focus-visible:ring-ring/50`), with
`aria-expanded` toggling a short disclosure:

> Access codes aren't live yet. Join the waitlist and we'll send yours when
> they are.

**Req 6.2 was amended for this, in `requirements.md`, before this design was
revised** — "secondary text link" now reads "secondary **text-styled
control**" (see "Amendments (design-review pass)"). This is no longer a
design-declared deviation: the requirement and the design agree.

The reason behind the amendment: there is no destination — an access-code
redemption backend is out of scope (Req 3.4) — and an `<a>` with no `href` is
not focusable and exposes no link role, which would fail Req 26.3 while
looking compliant. A `<button>` is the honest control for an affordance that
reveals text, keeps the same visual weight and the same position below the
CTA, and is keyboard-focusable with a visible ring. The disclosure text makes
the placeholder honest rather than mysterious.

### Numerals

`components/waitlist/wl-num.tsx` is the **only** place `font-mono
tabular-nums` is written in this group, mirroring
`components/marketing/num.tsx`. Two exceptions, both named: the code input
(the classes belong on the `<input>`) and the leaderboard's Member cell (the
classes belong on the `<td>` so the column keeps its width). `tabular-nums`
is `globals.css`'s own `@utility` — it emits `tabular-nums lining-nums
slashed-zero` plus `font-feature-settings: "tnum","zero"` — so no component
hand-writes `font-variant-numeric` (Req 25.8).

### Metadata

Route groups do not nest, so `app/(waitlist)` inherits only
`app/layout.tsx`'s `{ title: "Cantle" }` — none of the `(marketing)` group's
metadata reaches it. The group layout therefore declares its own:

```ts
import { WAITLIST_HOST, WAITLIST_SCHEME } from "@/lib/waitlist/host"

export const metadata: Metadata = {
  // NOT a second hardcoded hostname: one source, host.ts.
  metadataBase: new URL(`${WAITLIST_SCHEME}://${WAITLIST_HOST}`),
  title: { default: "Cantle waitlist — early access", template: "%s · Cantle waitlist" },
  description: "Join the Cantle waitlist for early access to borrowing USDC against your xStocks.",
  applicationName: "Cantle",
}
```

**`metadataBase` is derived, not retyped.** An earlier draft wrote
`new URL("https://waitlist.cantlefinance.xyz")` here, which made the design's
own single-declaration rule false the moment `NEXT_PUBLIC_WAITLIST_HOSTNAME`
was set: `host.ts` and the metadata would disagree about what host the page is
on. Deriving it also means a local override produces
`http://localhost:3000` rather than an unreachable `https://localhost:3000`.
This differs from `app/(marketing)/layout.tsx`'s deliberately hardcoded
`metadataBase` for a stated reason: that one pins a **canonical** tag, which
must not move with the deployment. Nothing in this group declares a
canonical, so there is no reason to freeze the host.

Each page sets its own `title` and `description` written for the waitlist host
(Req 5.4). No `openGraph` key is declared and no OG image file is created —
see "Deliberate omissions".

### Prerendering

`/join` reads no `cookies()`, no `headers()`, no `searchParams`, and no
`connection()`, so it stays prerenderable; all its state is client-side. That
is now true without qualification — the status gate's `?from=session` flag is
gone (see "Screen 3"), so nothing sends `/join` a parameter and nothing reads
one. No `<Suspense>` boundary is needed anywhere in the group, because no
component calls `useSearchParams()`.
`/join/status` reads the cookie and is dynamic **by design**, with
`export const dynamic = "force-dynamic"` making that explicit. No `new
Date()` appears in any render path — a build-time date would freeze — and
every date the UI shows arrives pre-formatted from SQL.

## Accessibility plan

Verified by reading the rendered markup, not asserted — there is no DOM test
infrastructure (no jsdom, no `@testing-library/*`, verified absent) and none
is added (Req 26.11). The handoff lists each item below with what was
checked and how.

| Requirement | Mechanism |
|---|---|
| Visible label on every input, including the code field | `<label htmlFor={id}>` + `useId()` in `field.tsx`. No placeholder stands in for a label. |
| Errors announced | `aria-invalid` on the control; message text in `notice.tsx`, a `<p role="status" aria-live="polite">` that is **always in the DOM** so the announcement fires when the text lands. Wired through `aria-describedby`. |
| Visible keyboard focus everywhere | `focus-visible:ring-3 focus-visible:ring-ring/50` on inputs and text-weight controls; `components/ui/button.tsx` already carries its own. `--ring` is `--primary`, which is the whole reason the extraction's invisible ring was overridden. |
| One `<h1>`, no skipped levels | One `h1` per screen (screens 1 and 2 never co-exist in the DOM); cards use `h2`; nothing uses `h3`. |
| Landmarks | `<header>`, `<main id="main">`, `<footer>` in the group layout. No `<nav>` is rendered, so none needs a label. |
| Skip link | First focusable element on every page, `sr-only` until focused, same pattern as the marketing layout. |
| Real table | `<table>` / `<caption>` / `<thead>` / `<tbody>` / `<th scope="col">`. |
| Decoration unreachable | `aria-hidden="true"` + `focusable="false"` on the SVG; `hidden` below `sm`. |
| No colour-only state | Every rate-limit, expiry, and validation state is a sentence in the live region. A red border never carries meaning alone. |
| Pending state | Buttons `disabled` + `aria-busy` while a request is in flight; the form carries `aria-busy` too. |
| Paste and keyboard on the code field | One `<input>`, `autoComplete="one-time-code"`, `maxLength={6}`. No multi-box widget, so there is no focus-stealing logic to get wrong. |

## Analytics

Four new `EventMap` keys and four new `EVENT_AREA` entries — **new lines
only**, nothing existing changed or removed (Req 27.6):

```ts
/** One per send-code request. `outcome` is closed; never an email. */
waitlist_code_requested: {
  outcome: "sent" | "rate_limited" | "invalid" | "unavailable" | "error"
}
/** One per successful verification. */
waitlist_code_verified: { first_verification: boolean }
/** One per failed verification. `reason` mirrors the route's closed enum. */
waitlist_verify_failed: {
  reason: "invalid" | "expired" | "locked" | "invalid_format" | "unavailable"
}
/** One per leaderboard load. Carries the row count, nothing identifying. */
waitlist_leaderboard_viewed: { rows_shown: number }
```

All four map to the existing `"waitlist"` `FeatureArea` member.
**`FeatureArea` is not widened** — it is the one line in this file guaranteed
to conflict with the parallel agent, and the current two-line declaration
would reflow to eight lines under `printWidth: 80` if a member were appended,
turning an additive edit into a rewrite of an existing declaration. Req 27.4
forbids it and this design does not need it.

Names are `snake_case`, shaped `object_action`; properties are `snake_case`.
No property carries an email, a masked email, an email hash, a position, a
member id, or an ordinal — nothing that identifies one member (Req 27.5).
Note what is *absent*: `waitlist_code_verified` does not carry the member's
position, which would be a per-member fingerprint.

Placement: the first three are **server-side**, captured with `captureServer`
and the request, so `commonProps` and `sanitizeProps` both run (Req 27.8).
`waitlist_leaderboard_viewed` is client-side from `LeaderboardPanel`, which
mirrors the existing `components/marketing/blog-post-view.tsx` beacon
pattern. Every client fetch sends `analyticsHeaders()`, so the server events
join the browser session — the same wiring `components/waitlist-form.tsx`
already uses.

### Every emission point, named

Declaring a key and never firing it is dead catalog, so the two route tables
above each carry an **Event** column with one row per outcome. The mapping in
full:

| Event | Fired from | Covering |
|---|---|---|
| `waitlist_code_requested` | `send-code`, every branch except the honeypot | `invalid` (400 ×2), `unavailable` (503), `rate_limited` (429 ×2 — IP axis and email axis), `error` (502 and 500), `sent` (200) |
| `waitlist_code_verified` | `verify`, the 200 path only | carries `first_verification` from the success path's statement 2 |
| `waitlist_verify_failed` | `verify`, **every** non-200 path | `reason` is always the same value the response body carries |
| `waitlist_leaderboard_viewed` | `LeaderboardPanel`, once after a successful load | `rows_shown` only |

Two consequences worth stating. First, **`waitlist_code_requested`'s
`outcome` union has no unreachable member** — the earlier draft declared
`invalid`, `unavailable`, and `error` with no call site, which is a catalog
entry that lies about what the product measures. Second, **the honeypot
branch emits nothing**, which is the one deliberate hole and is justified in
the send-code table: bot traffic must not land in the bucket that measures
human typos.

A failed verify emits one event and one event only; the route does not also
emit `waitlist_code_requested`. The two endpoints are separate funnel steps.

No call site is guarded with an "if PostHog key set" check: `capture` and
`captureServer` already no-op without a key and swallow their own errors
(Req 27.7). `sanitizeProps` is never bypassed; `posthog` is never called
directly (Req 21.7).

### The retired dialog event

`waitlist_dialog_opened`, its `EVENT_AREA` mapping, and the
`WaitlistTrigger` type **stay declared** when the dialog is deleted — removing
any of the three would be a non-additive edit and breach the grant (Req 24.5).
Each gains a one-line comment above it:

```ts
/**
 * Retired: components/marketing/waitlist-dialog.tsx was removed by the
 * cantle-waitlist-site spec and the CTAs now link to the waitlist host.
 * Kept declared because the events.ts grant is additive-only.
 */
```

No call site remains, so no event is ever emitted under that name again.

## Removing the marketing waitlist dialog

`components/marketing/waitlist-dialog.tsx` is deleted and **four** call sites
are replaced. This confirms assumption **A1**: the task brief named three, and
a fourth exists — verified by reading all four files this pass.

| File | Current | Replacement |
|---|---|---|
| `components/marketing/site-header.tsx` | `<WaitlistDialog trigger="nav" />` | `<a>` styled with `buttonVariants()`, default size — a primary-looking CTA at every width, exactly as now |
| `components/marketing/hero.tsx` | `<WaitlistDialog trigger="hero" size="lg" />` | the same `<a>` with `buttonVariants({ size: "lg" })`, keeping the larger size |
| `components/marketing/waitlist-band.tsx` | `<WaitlistDialog trigger="closing_band" />` | default-size `<a>` |
| `app/(marketing)/blog/[slug]/page.tsx` | `<WaitlistDialog trigger="blog_post" />` | default-size `<a>` |

All four are **real links**, not buttons with handlers: `<a href={waitlistUrl()}
rel="noreferrer">Join the waitlist</a>`, keyboard-focusable with the visible
focus ring `buttonVariants` already provides via
`focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50`.
Cross-host links are written as a plain `<a>` with `rel="noreferrer"`, which
is the convention `components/marketing/text-link.tsx` documents for exactly
this case; `next/link` is for in-app navigation and `@next/next/no-html-link-for-pages`
does not fire on an absolute cross-origin URL.

`buttonVariants` is imported from `@/components/ui/button`, which already
exports it — no edit to `components/ui/**`. The label stays "Join the
waitlist" so nothing in the page's copy or rhythm shifts.

`href` comes from `waitlistUrl()` in `lib/waitlist/host.ts` — the same
configured hostname `proxy.ts` uses, so there is no second hardcoded string
in a component (Req 24.4).

A single shared helper component for the four links was considered and
rejected: it would be a fifth new file in `components/marketing/**`, which
Req 2.5 restricts to exactly this one purpose. Four three-line `<a>` elements
touch four files that must be touched anyway.

`components/waitlist-form.tsx`, `POST /api/waitlist`, and
`app/(app)/waitlist/page.tsx` are left working and unedited (Req 24.6).

**One stale comment is left in place on purpose.**
`components/marketing/mobile-nav.tsx` says "the header's own WaitlistDialog is
visible at this width, so there is no waitlist trigger in here to
double-count" (read this pass). After this change there is no
`WaitlistDialog`, so the sentence is false. Req 24.8 makes four marketing
files the *only* ones this spec touches, and `mobile-nav.tsx` is not one of
them — so correcting it would be the violation, not leaving it. It is listed
in the handoff as a one-line follow-up for the marketing agent. (Contrast
`proxy.ts`'s header comment, which this spec *does* amend: that file is a
shared file this spec edits, and Req 2.3a sanctions the comment change by
name.)

**Formatting: a scoped write, never a repo-wide one.** `app/(marketing)/` is
no longer in `.prettierignore` (verified — the exclusion is now a comment
explaining its own removal), and `bun run format` is
`prettier --write "**/*.{ts,tsx,mts}"` (verified in `package.json`). That
glob covers `app/(marketing)/**`, `app/layout.tsx`, `app/providers.tsx`,
`components/ui/**`, `components/waitlist-form.tsx`, and `lib/env/**` — every
one a path Req 2.4 or 2.5 forbids this spec from reformatting. The earlier
draft's "run `bun run format`, then `git diff --stat`" is detection *after*
the write, and the only cleanup — `git checkout` / `git restore` / `git
stash` on those paths — is forbidden outright by `marketing-app-split.md`. It
could produce a state the executor is not allowed to undo.

So: **`bun run format` is not run by this spec.** The write is scoped
explicitly to owned paths plus the five sanctioned marketing files:

```bash
# run from seeker/ — the ONLY formatting write this spec performs
bunx prettier --write \
  'app/(waitlist)/**/*.{ts,tsx}' \
  'components/waitlist/**/*.{ts,tsx}' \
  'app/api/waitlist/**/*.ts' \
  'lib/waitlist/**/*.ts' \
  'lib/email/**/*.ts' \
  'scripts/migrate-waitlist-site.mts' \
  proxy.ts \
  lib/analytics/events.ts \
  components/marketing/site-header.tsx \
  components/marketing/hero.tsx \
  components/marketing/waitlist-band.tsx \
  'app/(marketing)/blog/[slug]/page.tsx'
```

`bun run format:check` is then run **read-only**, as the gate CI runs. Any
failure it reports outside the list above is recorded in the handoff and left
alone (Req 28.8, 2.6) — it belongs to whoever owns the file.

`proxy.ts` and `lib/analytics/events.ts` are in the write list because this
spec edits them. That is safe without risking an unrelated reflow for a
reason verified this pass: **`bun run format:check` passes on the tree as it
stands** ("All matched files use Prettier code style!"), so every existing
line is already in its canonical form and a scoped `--write` can only
normalize the lines this spec added. `.env.example` is not in the list
because the glob is `.ts`/`.tsx`/`.mts` only.

## Commit discipline

Six commits, in order. Each shared-file edit is its own commit so a conflict
with the app agent on `foundation` is a one-hunk resolution rather than a
rewrite.

| # | Scope | Contents |
|---|---|---|
| 1 | `package.json`, `bun.lock` | `resend` pinned exactly, plus the `migrate:waitlist-site` script entry. Nothing else. |
| 2 | `lib/analytics/events.ts` | four `EventMap` keys, four `EVENT_AREA` entries, three retired-comment blocks. Additive only. |
| 3 | `.env.example` | the `WAITLIST_SESSION_SECRET` block. |
| 4 | `proxy.ts` + `lib/waitlist/host.ts` | the routing branch and its import target, together — the import must not land in a commit where the target does not exist, or the build breaks. |
| 5 | `app/(waitlist)/**`, `components/waitlist/**`, `app/api/waitlist/{send-code,verify,status,leaderboard}/**`, `lib/waitlist/**` (minus `host.ts`, landed in 4), `lib/email/**`, `scripts/migrate-waitlist-site.mts`, every test file | the feature. |
| 6 | the four marketing call sites + the dialog deletion | **must be one commit.** A commit that deletes the component without fixing an importer, or fixes importers while the component still exists with no caller, breaks or orphans the build. Run `bun run build` before it. |

Per `agent-workflow.md`, Executors do not commit; the Planner makes these at
the wave checkpoints. The table is the ordering and grouping the Planner
needs, not a licence to commit.

If any edit to a shared file would restructure it — reorder, reflow, rename,
widen a union, or change an existing entry — the executor stops and files a
blocker rather than editing. The one existing line this design knowingly
changes is `proxy.ts`'s header comment, declared under "Routing" with its
fallback.

## Test plan

`bun test`, from `seeker/`. Every tested module is free of `server-only`,
which is a verified hard constraint, not a preference.

### `lib/waitlist/codes.test.ts`

- `generateCode` returns exactly 6 characters, all digits, across 10,000
  draws; the set of first digits covers 0–9 (so leading zeros are reachable);
  `/^\d{6}$/` holds for every draw.
- Uniformity smoke test: over 10,000 draws no single value repeats more than
  a loose bound — enough to catch a broken generator without being flaky.
- `digestCode` is 32 bytes, deterministic for the same key, and **different
  for a different key** (proving the key participates).
- `codesMatch` is true for equal digests, false for digests differing in the
  last byte, and false (not a throw) for a length mismatch.
- `isExpired` at `nowMs` one millisecond before, exactly at, and one after
  `expiresAtMs`.
- `isBurned` at `attempts` = 0, 4, 5, 6 against `MAX_VERIFY_ATTEMPTS`.
- The plaintext never appears in a digest: `digestCode(code, k)` as hex does
  not contain the code string.

### `lib/waitlist/keys.test.ts`

- `deriveKey` returns 32 bytes for each domain.
- The three domains yield **three different keys** from the same secret.
- The same `(secret, domain)` pair is stable across calls.
- A different secret yields a different key for the same domain.

### `lib/waitlist/session.test.ts`

- Round trip: `verifySession(signSession(p, k), k, now)` deep-equals `p`.
- Tamper rejection, one case per mutation: a flipped byte in the payload
  segment; a flipped byte in the signature segment; a `v2.` prefix; two
  segments instead of three; non-base64 garbage; valid base64 that is not
  JSON; JSON missing `sub`; JSON with a string `sub`. Every one returns
  `null`, none throws.
- Expiry: valid one second before `exp`, `null` exactly at `exp`, `null`
  after.
- Cross-key rejection: a token signed with the `code` key does not verify
  with the `session` key.
- No email can be smuggled: the payload schema is `{ sub: number, exp:
  number }` and a payload with an extra `email` key is stripped by the parse,
  so the round trip never returns it.

### `lib/waitlist/rate-limit.test.ts`

Every count fed to `isOverCap` in these tests is a count of **prior** events,
because that is what both axes produce (see "The counted window, stated once
for both axes"). A comment in the test file says so, so the boundary numbers
below cannot be misread as counting the current request.

- `isOverCap` across the email axis boundary: counts 0, 1, **2 → allowed
  (this is the third code)**, **3 → blocked (the fourth)**, 4 → blocked.
  This is the explicit "boundary at the third code per email" case.
- `isOverCap` across the IP axis boundary: 8 → allowed, **9 → allowed (this
  is the tenth attempt)**, **10 → blocked (the eleventh)**, 11 → blocked.
  Same convention as the email axis, which is the point: a single
  `isOverCap` with one meaning.
- `windowStart` returns `now − windowMs` for a numeric window and **`null`
  for a `null` window**, which is the lifetime-cap mode. A test asserts the
  lifetime mode counts every send regardless of age, proving the A2 flip is
  one constant.
- Window edges: a send exactly at `windowStart` and one millisecond either
  side.
- `clientIpKey` precedence, one case each: `x-vercel-forwarded-for` wins over
  both others; `x-real-ip` wins when the Vercel header is absent;
  `x-forwarded-for` is used only when both are absent. Whitespace is trimmed
  and an empty-string header counts as absent. With no usable header it
  returns `SHARED_IP_BUCKET`.
- **The spoof case, as its own named test.** Given only
  `x-forwarded-for: "1.2.3.4, 9.9.9.9"`, `clientIpKey` returns the
  **rightmost** entry (`9.9.9.9`), not the leftmost. A caller can prepend to
  that header but cannot stop the platform appending, so reading the right is
  what makes the fallback non-spoofable. A test asserting `1.2.3.4` would be
  asserting the bug.

### `lib/waitlist/points.test.ts`

- `sumPoints([])` is `0`, not null or `NaN`.
- `sumPoints` adds correctly across several events.
- The award constants are asserted **against `points.ts` and nothing else**:
  `POINTS_EMAIL_VERIFIED` is a positive integer and
  `POINT_KIND_EMAIL_VERIFIED` is a non-empty string. The test does **not**
  import `queries.server.ts` — that file carries `server-only`, which under
  bun is a bare `throw` on import, so the test would die at import time and
  take `bun test` with it (Req 28.2). Drift is prevented structurally
  instead: `queries.server.ts` imports the constant from here and binds it as
  a SQL **parameter**, so there is no second literal for a rename to miss.

### `lib/waitlist/leaderboard.test.ts`

- `memberLabel(938)` is `"Member 938"`; `memberLabel(1204)` is `"Member
  1204"` — **not** grouped.
- `toLeaderboardRow` produces `{ rank, member, points }` with the rank passed
  in.
- **The serializer cannot emit an email**, as a `fast-check` property: for
  arbitrary `memberNo`/`points`, plus a contaminated input carrying
  `email: "a@b.co"` cast through `unknown`, `JSON.stringify(row)` never
  matches `/@/` and `Object.keys(row)` equals exactly
  `["rank", "member", "points"]`.
- Rank derivation over a fixture ordered by points desc / verified asc /
  member_no asc produces 1..n with no gaps, and a three-way points tie is
  broken by `verified_at` then `member_no`.

### `lib/waitlist/api.test.ts`

- **Email-rule parity**: a shared fixture corpus (valid, uppercase,
  whitespace-padded, 254-char, 255-char, missing `@`, missing TLD, empty)
  produces identical accept/reject and identical normalized output from
  `sendCodeRequestSchema` and from `waitlistRequestSchema`. This is the test
  that stops the duplicated rule drifting from `lib/waitlist/schema.ts`.
- `verifyRequestSchema` accepts `"123456"` and `" 123456 "`; rejects
  `"12345"`, `"1234567"`, `"12 34 56"`, `"12345a"`, `""`, and `"١٢٣٤٥٦"`
  (non-ASCII digits).
- Honeypot: `website` optional, rejected above 200 characters.

### `lib/waitlist/host.test.ts`

- `WAITLIST_HOME` is a member of `WAITLIST_PATHS`.
- `isWaitlistHost` matches the bare host, the host with a port, and rejects
  a different host and the empty string.
- `isWaitlistPath` matches `/join` and `/join/status`, rejects `/joined` and
  `/`.
- `waitlistUrl()` is absolute, carries `WAITLIST_SCHEME`, and ends in
  `WAITLIST_HOME`; `waitlistUrl("/join/status")` targets the same host.
- **`WAITLIST_SCHEME` covers both branches**, not just the default: `https`
  for a `*.cantlefinance.xyz` host and `http` for a `localhost:3000`
  override. Because `WAITLIST_HOST` is read from `process.env` at module
  load, the localhost case is exercised by setting
  `process.env.NEXT_PUBLIC_WAITLIST_HOSTNAME` and re-importing the module
  with a cache-busting query (`await import("./host.ts?localhost")`), which
  bun's loader treats as a distinct specifier. **Verified under bun 1.3.11
  this pass** on a throwaway two-module reproduction: the first import read
  the default host and yielded `https`, and after mutating `process.env` the
  `?bust` import re-evaluated the module and yielded `localhost:3000` /
  `http`. Asserting `https://` unconditionally would pass while the
  documented local-testing path was broken.
- No `WAITLIST_PATHS` entry collides with `APP_PATHS`' `/waitlist`, `/blog`,
  `/spike`, or `/`.
- `MARKETING_URL` is an absolute `https://` URL on `cantlefinance.xyz` and
  carries no path, so the layout's two links append nothing.

### `lib/email/verification-code.test.ts`

- The subject is the exact expected string and **does not contain the code**.
- The HTML contains the code and the literal `10 minutes`.
- The plain-text part contains the code **and** the expiry (Req 17.8).
- Neither part contains `http`, `src=`, `<img`, or `@font-face` — no remote
  resource, no tracking pixel.
- The only hex literals in the HTML are the five pinned values; a regex for
  `#[0-9a-fA-F]{3,6}` finds nothing outside that set.
- A code with leading zeros (`000123`) renders intact.
- **Render to file**: writes the HTML and text to
  `${os.tmpdir()}/cantle-verification-code.{html,txt}` and logs the paths.
  Outside the repo, so nothing is committed.

### `lib/email/send.test.ts`

- With a stub `SendFn`, `sendVerificationCode` is called with exactly the
  expected `from`, `to`, `subject`, `html`, and `text` — asserted on the
  captured argument object, key by key.
- A stub that throws yields `{ ok: false, kind: "provider_error" }` carrying
  `name` and `message` and **nothing else** — specifically not the recipient.
- An empty `from` or an empty code yields
  `{ ok: false, kind: "not_configured" }` and the stub is **never called**.
- The result type forces the caller to narrow: a success is never implied by
  the absence of a throw.

### What is **not** covered by `bun test`, and how it is verified instead

| Area | Method |
|---|---|
| The SQL | **Read, not run.** Every statement reviewed against this document's schema section. Nothing is executed against `DATABASE_URL` (hard stop 1, Req 28.5). |
| Route wiring, status codes, cookie headers | Hand-traced against the per-route tables above, recorded in the handoff. There is no HTTP test harness and none is added. |
| Rendered markup and accessibility | Read from the source, item by item against the accessibility table, recorded in the handoff (Req 26.11). |
| Real mail | Never sent. |
| Live DNS for `waitlist.cantlefinance.xyz` | The user's to configure. |

### Other gates

- `bun run typecheck` and `bun run lint` pass, run from `seeker/`.
- `bun run build` passes — **required**, because commit 6 deletes a component
  with four importers and the spec adds a route group (Req 28.4).
- The **scoped** `bunx prettier --write` from "Removing the marketing
  waitlist dialog" is run before handoff; `bun run format:check` then passes
  read-only. `bun run format` is never run — it writes to paths Req 2.4/2.5
  forbid.
- Theme compliance: the marketing spec's hex/arbitrary-bracket grep, re-scoped
  to this spec's directories, **with one alternative added to the bracket
  half**. It must print nothing. It runs as **`/usr/bin/grep`** by absolute
  path because `grep` is aliased to ripgrep in this shell (verified this
  pass: `type grep` → "grep is an alias for rg"), and `rg` rejects `-E`
  alongside `--include`, which would make a failing gate read as a passing
  one:

  ```bash
  # run from seeker/ — both lines must print nothing
  for d in 'app/(waitlist)' components/waitlist lib/waitlist; do
    [ -d "$d" ] || echo "GATE BROKEN: missing $d"
  done

  /usr/bin/grep -rnE "(#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?\b|[a-z](-|:)\[|\[&)" \
    --include='*.tsx' --include='*.ts' \
    'app/(waitlist)' components/waitlist lib/waitlist \
    | /usr/bin/grep -v 'href="#'
  ```

  **The `|\[&` alternative closes a hole in the copied pattern.** Req 25.2
  bans `[&_svg]:...` by name, but `[a-z](-|:)\[` needs a letter plus `-` or
  `:` immediately before the bracket, and a variant at the start of a class
  (or after a space) has neither. Reproduced this pass on a three-line
  fixture: the original pattern matched `bg-[#AA87FA]` and
  `has-data-[x]:flex` but **not** `[&_svg]:size-4`; with `|\[&` appended, all
  three match. The marketing design's note that its bracket half "returns …
  `[&_svg]:…`" when pointed at `components/ui/` is true of the *line* grep
  printed, not of that token — the line matched on something else. Req 25.10
  asks for the marketing gate; this is that gate plus the one token its ban
  list names and its pattern missed.

  **The `-d` precondition is not decoration.** Reproduced this pass: with
  `--include`, BSD grep given a nonexistent directory prints **nothing** and
  exits 1 — indistinguishable from a clean result — while the same grep
  *without* `--include` errors and exits 2. So a misspelled or not-yet-created
  path makes this gate pass vacuously. The existence check is what turns it
  back into a real gate.

  `lib/email/` is **excluded from the scope** on purpose: the template is the
  single sanctioned place for literal hex (Req 17.5/25.2), and including it
  would guarantee a failing gate on a correct implementation.
- `dark:` must not appear in any owned file, with the same precondition:
  `/usr/bin/grep -rn 'dark:' --include='*.tsx' --include='*.ts' 'app/(waitlist)'
  components/waitlist lib/waitlist` → nothing.
- Handoff and blocker reports go to
  `.kiro/specs/cantle-waitlist-site/handoffs/<task-id>.md`, one file per task.

## Edge cases

| Case | Behaviour |
|---|---|
| Already-verified email submits on screen 1 | A fresh code is mailed; on verification the visitor lands on their own status page. No second points award. |
| Two codes requested in quick succession | The second supersedes the first (`burned_at` set in the issue batch). Only the newest can verify. A visitor who types the older one sees `invalid`. |
| Two tabs verify the same code simultaneously | The guarded `update … where consumed_at is null` lets exactly one win; the loser gets `invalid`. No double points (unique index), no double member number (`case` guard). |
| "Use a different email" with a live code | The code stays valid until it expires, is used, or is burned. The step state and the `sessionStorage` key are cleared. |
| Reload on screen 2 | `sessionStorage` restores the email and the step. No second send. |
| Reload on screen 3 with an expired cookie | The page gate redirects to `/join` — no query parameter. Screen 1's standing copy is the neutral message. No error reveals whether a member id exists. |
| Node and Postgres clocks disagree | Node ahead → the route returns `expired` before attempting the consume; nothing inconsistent is observable. Node behind → the route proceeds and the consume guard's `expires_at > now()` rejects it, so the caller sees `invalid` rather than `expired`: a wrong label on a code that is dead either way. No skew lets an expired code verify. |
| Two concurrent send-codes for one address at the cap | The `select … for update` on the signup row serializes them; the second's guarded insert counts the first's committed row and returns zero rows → 429. Three sends, never four. |
| Resend fails after the reservation was taken | The reservation row is deleted by id and 502 returns, so the quota is restored. If that delete also fails, the visitor has lost one of three sends; logged, bounded at one row, and never the other direction. |
| Two concurrent wrong codes on the same code row | Each `update … set attempts = attempts + 1, burned_at = case …` re-reads the row under its own row lock, so the counter lands at +2 and the burn fires exactly once, on whichever attempt crosses the cap. |
| Resend outage mid-flow | 502; the send quota is **not** consumed; the code row exists but nobody has it, and the next successful send supersedes it. |
| Signing secret rotated | Every existing cookie fails verification and every visitor is redirected to `/join`. Codes issued before the rotation can no longer be verified, because their digests were keyed with the old secret. Acceptable; stated so nobody rotates it casually. |
| Database unavailable | send-code and verify return 500; status 500; the leaderboard panel renders the honest empty state. No path invents data. |
| Leaderboard with zero members | The honest empty state, with `member_count: 0`. |
| A member with zero points | Shows `0`. They still have a position and a leaderboard row (ordering puts them last among members by `verified_at`). |
| `x-forwarded-for` absent | The shared IP bucket. Conservative, never unlimited. |
| A code of `000000` | Stored and compared as the 6-character string. Reachable and valid. |
| An existing pre-migration row | An unverified signup: no position, no points, no leaderboard row. Submitting that email on screen 1 issues a code and verification promotes it to a member, keeping its original `created_at`. |

## Deliberate omissions

- **No OG image for the waitlist host.** `app/(waitlist)/opengraph-image.tsx`
  is inside the grant path-wise, but no requirement asks for it and the brand
  assets it would draw on (`public/brand/**`) belong to the marketing spec.
  Flagged as a cheap, non-blocking follow-up — a card mirroring
  `app/(marketing)/opengraph-image.tsx` — rather than silently built or
  silently dropped.
- **No `robots.ts` or `sitemap.ts`.** Not requested; the status page sets its
  own `robots: { index: false }`.
- **No `not-found.tsx` or `error.tsx`** for the group, and the consequence
  stated rather than glossed: the only `not-found` in the tree is
  `app/(marketing)/not-found.tsx`, so an unknown path on
  `waitlist.cantlefinance.xyz` renders the **marketing** 404 — marketing
  header, marketing footer, marketing chrome, on the waitlist host. That is
  accepted. A group `not-found.tsx` would be three more owned files for a
  page nobody is routed to, and `app/(marketing)/not-found.tsx` is a file Req
  2.5 puts out of reach anyway. Listed in the handoff as a known cosmetic
  consequence, not a defect.
- **No "you are here" marker on the leaderboard.** It would link the
  published pseudonym to the session, which is the exact coupling the
  `id`/`member_no` split exists to prevent.
- **No admin surface, CSV export, points-adjustment endpoint, or rate-limit
  reset endpoint** (Req 18.8 and the Out of Scope list). Resets are SQL the
  user runs.
- **No referral mechanic, no Telegram, no bot, no marketing dialog, no
  second access-code path.** All four are ruled out by the user and by
  Req 3.
- **`FeatureArea` is not widened** and `blog_post_viewed` is not touched;
  both belong to other agents.

## Assumptions, resolved

| # | Assumption | Verdict |
|---|---|---|
| A1 | Four dialog call sites, not three | **Confirmed** by reading all four files. Req 24.2's list is right. |
| A2 | "3 codes per email" is a rolling 24h window | **Confirmed**, with `EMAIL_WINDOW_MS: number \| null` as the one-constant flip to a lifetime cap, plus a test for the `null` mode. No escalation needed. |
| A3 | The waitlist host renders on the light surface | **Confirmed**: `forcedTheme="light"` read in `components/theme-provider.tsx`; no `.dark` wrapper, no theme code. `design.md` is not edited; the gap stays recorded. |
| A4 | "of N members" counts members, not signups | **Confirmed**; both figures come from the same `verified_at is not null` population. |
| A5 | New env vars are parsed in a waitlist-owned module | **Confirmed**: `serverSchema` lives in `lib/env/schema.ts`, which the grant does not name. `lib/waitlist/config.server.ts` uses `parseEnv` with a local schema, the pattern `scripts/migrate-waitlist.mts` and `lib/analytics/server.ts` already use. Two files leave the collision surface. |
| A6 | `resend` resolves to 6.32.1 | **Confirmed against the registry this pass.** Also recorded: two transitive deps, an optional `@react-email/render` peer that is not needed, `node >= 20`. The implementer re-resolves and pins at install time. |

## Open questions, answered

| # | Question | Answer |
|---|---|---|
| 1 | Rolling window or lifetime cap? | Rolling 24h, with the lifetime mode one constant away. See A2. |
| 2 | The group's top-level path segment | **`/join`**. `/`, `/waitlist`, `/blog`, `/spike` verified occupied; `/join` is free. |
| 3 | The pseudonym ordinal's source | A dedicated `member_no` from its own sequence, assigned at first verification. Not `id` (that is the session subject), not a read-time row number (not stable). It is a counter, so it was never computed from an address and cannot be reversed to one. |
| 4 | Screen 2 reload behaviour | `sessionStorage` holding the normalized email only, under `seeker:waitlist:email`. Cleared on successful verify, on "Use a different email", and on tab close. The alternative forces a second send against a 3-send cap. |
| 5 | Screens 1 and 2: one route or two | **One** (`/join`). Two would put the email in a URL or lose it on reload; both are forbidden. |

---

## Responses to the design review

Review: `design-review.md` / `design-review.json`, verdict
`CHANGES_REQUESTED`. **All 2 HIGH and all 11 MEDIUM findings are addressed.**
The 12 NITs are addressed too, except where noted. Three findings required
amending `requirements.md` rather than the design; those amendments were
landed first and are recorded in that document under "Amendments
(design-review pass)", because a design cannot amend a requirement.

| # | Sev | Response |
|---|---|---|
| **H1** | HIGH | **Fixed.** All four missing statements are now written out under "POST /api/waitlist/verify": the join-on-email candidate lookup, the atomic increment-and-burn `update`, the consume guard's `$1` source, and an explicit five-step **ordered precedence list**. The lookup's predicate is now `consumed_at is null` **only** — dropping `burned_at is null` is what makes `locked` reachable (Req 14.6); the contradiction with the old liveness definition is gone. The index was redefined to match: `waitlist_codes_unconsumed_idx on (signup_id, created_at desc) where consumed_at is null`, with a comment saying it must see burned rows. Increment and burn are **one** statement, so two concurrent failures cannot both read `attempts = 4`. |
| **H2** | HIGH | **Fixed by inverting the dependency.** `POINT_KIND_EMAIL_VERIFIED` is declared only in the pure `lib/waitlist/points.ts`; `queries.server.ts` imports it and binds it as SQL `$2`. The literal `'email_verified'` is removed from the design's insert snippet. `points.test.ts` now asserts against `points.ts` alone, and the "asserted against the literal in `queries.server.ts`" clause is deleted — it specified a test that could not execute. |
| **M3** | MED | **Fixed by reordering, and the convention written down.** New section "The counted window, stated once for both axes": neither axis counts the current request, so one `isOverCap` has one meaning. The IP batch is now `[countIpWindow, insertIpAttempt]`, making `MAX_ATTEMPTS_PER_IP = 10` an actual 10. `rate-limit.test.ts` gains the IP boundary at 8/9/10/11 with a comment pinning the convention. |
| **M4** | MED | **Fixed with a guarded write plus a row lock.** The email axis is now `sql.transaction([lockSignup, reserveSend])`: `select … for update` on the signup row serializes concurrent send-codes for one address, and the reservation is a guarded `insert … select … where (count) < $3 returning id`. The lock is explained as load-bearing — a guarded insert alone loses under `READ COMMITTED`. Req 18.6 is preserved by **reserve-then-release**: the reservation is deleted by id if Resend fails. `select … for update` is chosen over `isolationLevel: "Serializable"` (verified available) because 40001 needs a retry loop the HTTP driver does not give. |
| **M5** | MED | **Fixed, with the trust boundary named.** `vercel.json` was read this pass (`regions: ["iad1"]`), so the platform is Vercel. Order is now `x-vercel-forwarded-for` → `x-real-ip` → `x-forwarded-for` **rightmost** → `SHARED_IP_BUCKET`, with the reason spelled out (the header is append-style, so a caller-supplied value sits leftmost). The design separates what it verified from what it relies on in Vercel's platform docs, and states that if the trusted header is absent the IP axis is **best-effort** and the email axis is the real limit. A named spoof test asserts the rightmost entry is chosen. |
| **M6** | MED | **Fixed by option (a).** `?from=session` is deleted. The gate calls `redirect("/join")`, full stop, and the design says in both places that screen 1's standing copy satisfies Req 8.1's "neutral message". "Prerendering" now states that `/join` reads no parameter because none is sent, and that **no `<Suspense>` boundary is needed anywhere** since nothing calls `useSearchParams()`. |
| **M7** | MED | **Fixed in `requirements.md`, then in the design.** 4.2 amended to "`proxy.ts` SHALL **consume** a `WAITLIST_PATHS` constant, declared in `lib/waitlist/host.ts`…"; new **2.3a** sanctions the one-line `proxy.ts` header-comment amendment by name. The design's "reads a requirement by intent" framing and the "fallback is to file a blocker" escape are both deleted — an executor no longer decides anything. The `proxy.md` tension is addressed directly: the "must export a single function" line is quoted as the reason re-exporting from `proxy.ts` is not an escape hatch, and the "shared modules or globals" warning is read in context (it is about passing *state*, per the sentence that follows it), with the permanent constraint stated — **`host.ts` must never gain an import**. |
| **M8** | MED | **Fixed by construction.** Both route tables gained an **Event** column, one row per outcome, plus a new "Every emission point, named" subsection mapping all four keys. `waitlist_code_requested`'s `invalid`, `unavailable`, and `error` members now have call sites; `waitlist_code_verified` fires on the 200 path with the `first_verification` statement 2 already returns; **every** verify non-200 emits `waitlist_verify_failed` with the same `reason` as the body. The honeypot branch emits **nothing**, stated with its reason (bot traffic must not pollute the human-typo metric). |
| **M9** | MED | **Fixed.** `metadataBase` is now `new URL(\`${WAITLIST_SCHEME}://${WAITLIST_HOST}\`)`, and the contrast with `app/(marketing)/layout.tsx`'s deliberately-frozen `metadataBase` is explained (that one pins a canonical; this group declares none). `MARKETING_URL` is added to `lib/waitlist/host.ts` and named in its export list, giving the group's two outbound links a declared source — `MARKETING_ORIGIN` is a non-exported const in a file Req 2.5 puts out of reach. `host.ts` stays import-free. |
| **M10** | MED | **Fixed.** `WAITLIST_SCHEME = WAITLIST_HOST.startsWith("localhost") ? "http" : "https"`, one line, with the consequence stated (all four marketing CTAs would otherwise point at `https://localhost:3000/join`). `host.test.ts` covers **both** branches; the localhost branch is exercised by mutating `process.env` and re-importing under a cache-busting query, **verified working under bun 1.3.11 this pass** on a throwaway reproduction. |
| **M11** | MED | **Fixed by scoping the write.** `bun run format` is **not run by this spec** — the repo-wide glob writes to `app/(marketing)/**`, `components/ui/**`, `lib/env/**` and more, and the only cleanup is forbidden by steering. Replaced with an explicit `bunx prettier --write` glob list covering owned paths, `proxy.ts`, `lib/analytics/events.ts`, and the four sanctioned marketing files. `bun run format:check` is the read-only gate; failures outside the list go in the handoff (Req 28.8). Safety of including the two shared files is grounded in a check run this pass: `format:check` currently passes on the whole tree, so a scoped write can only normalize newly added lines. |
| **M12** | MED | **Fixed.** New Database subsection "Which insert the 'on conflict do nothing' NFR binds": the NFR binds `insertWaitlistEmail` and `POST /api/waitlist`, both verified unchanged; send-code needs `do update` because `do nothing` returns zero rows for a duplicate and Req 10.3 forbids a branch. The non-writing CTE alternative is written out so the Planner can take the stricter reading without redesigning anything. |
| **M13** | MED | **Fixed in `requirements.md`, then in the design.** 6.2 amended from "secondary text link" to "secondary **text-styled control**", with the accessibility reason and the label kept **verbatim including the arrow**. The design's heading and label are now `Have an access code? →`, with a note that the arrow is a literal character in the text node (so it is part of the accessible name), and the "stated deviation" framing is replaced by a pointer to the amendment. |
| N14 | NIT | **Fixed.** Gate pattern gains `|\[&`. Reproduced on a three-line fixture this pass: the original matched `bg-[#AA87FA]` and `has-data-[x]:flex` but **not** `[&_svg]:size-4`; with the alternative, all three match. The `-d` precondition is untouched. The marketing design's claim that its pattern "returns `[&_svg]:…`" is explained as a line-level match, not a token match. |
| N15 | NIT | **Fixed.** Run order — `migrate:waitlist` first, then `migrate:waitlist-site` — stated in the script's top-of-file banner and in the handoff, with the reason (`if not exists` guards the column, not the table). |
| N16 | NIT | **Fixed.** The group layout's outermost element carries `min-h-svh bg-background text-foreground`, mirroring `app/(app)/layout.tsx` minus `.dark`, with steering's reason quoted. |
| N17 | NIT | **Fixed.** Pending copy is **"Sending..."** / **"Verifying..."** (three periods, matching `waitlist-form.tsx`'s `"Joining..."`); the resend confirmation is **"A new code is on its way."**, announced in the live region and carrying no address or count. |
| N18 | NIT | **Fixed.** `mobile-nav.tsx`'s now-false comment is called out as **deliberately left in place** — Req 24.8 makes editing it the violation — and listed in the handoff as a follow-up for the marketing agent. Contrasted explicitly with `proxy.ts`'s comment, which Req 2.3a sanctions amending. |
| N19 | NIT | **Fixed.** New "Two parameterization forms" note: the tagged template allocates a fresh placeholder per interpolation, so both rate-limit window predicates use `sql.query(text, params)` with an explicit array and the form `($2::timestamptz is null or created_at > $2)`. `NeonQueryFunction.query` verified at `index.d.ts:837` and on the in-transaction interface at `:889`. The cast is explained (null needs a pinned type). |
| N20 | NIT | **Fixed.** Rationale replaced with "the parentheses are required: `::` cannot be applied to an aggregate before its `over` clause", i.e. a syntax error rather than a silent misparse. |
| N21 | NIT | **Fixed.** Token table relabelled in render order, outermost first: `#F7F7F7 --card → the OUTER canvas`, `#FFFFFF --background → the INNER card surface`. The transposition is acknowledged. |
| N22 | NIT | **Fixed.** Both GET routes export `export const GET = withServerMetrics(ROUTE, handler)`, stated in the shared-shape paragraph with why the wrapper is not optional on a GET. |
| N23 | NIT | **Fixed.** A paragraph reconciles `sessionStorage` with Req 21's title: the address lives in Postgres and, for one tab's lifetime, in that tab's own per-tab storage, which is not a transmission channel — and none of 21.1–21.6's six enumerated channels. |
| N24 | NIT | **Fixed.** Stated that `app/(marketing)/not-found.tsx` is the only `not-found` in the tree, so a bad path on the waitlist host renders **marketing chrome**, and that the cross-group chrome is accepted with its reason. Listed in the handoff. |
| N25 | NIT | **Fixed.** `and s.member_no is not null` added to the leaderboard's `where`, with the honest framing: the verify path's one-statement write makes a verified row without an ordinal impossible, but the column is nullable and the type cannot encode the invariant, so the query enforces it rather than publishing `"Member null"`. |

### What this revision did not change

- **The stack is unchanged.** Next.js 16.3.4 / Node runtime, Postgres via
  `@neondatabase/serverless@1.1.0`, `zod@4.6.5`, `node:crypto`, `bun:test` +
  `fast-check@4.10.2`, and exactly one new dependency (`resend`, pinned).
  No finding questioned it and nothing here reopens it.
- **The two hard stops.** No migration is executed; no mail reaches the
  network. Every claim in this document is verified by reading source,
  reading type definitions, or running a throwaway script — never by
  querying `DATABASE_URL` or calling `resend.emails.send`.
- **Commit discipline.** Still six commits, each shared-file edit on its own,
  with `lib/waitlist/host.ts` landing in the same commit as `proxy.ts` (the
  import must not outlive its target) and the dialog deletion in the same
  commit as its four call sites.
- **The non-enumerating contract.** Screen 1 treats 429 exactly like 200;
  wrong-code and no-outstanding-code still collapse to one `invalid`; every
  401 body is byte-identical. H1's new precedence list makes `locked` and
  `expired` reachable *without* widening what a caller learns about an
  address they have not named.





