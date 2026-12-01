# Implementation Plan: cantle-marketing-app-split

> **Superseded (2026-10-29).** Cantle is now one app on one host. The
> hostname split, the user-owned paths, and the ownership rules in this spec
> are replaced by `.kiro/steering/single-app.md`. Kept for history only.

## Overview

Two waves on branch `foundation`. Wave 0 lands every contract and has no internal dependencies: env and the dependency, the waitlist schema, the Proxy, and docs. Wave 1 builds the waitlist backend and page against those contracts, plus an optional Proxy test. The Planner checkpoints after each wave. The final checkpoint runs the runtime checks against a dev server that has no database.

- Paths are relative to `seeker/` unless they start with `/` (workspace root) or `.kiro/`.
- Handoffs and blockers go to `.kiro/specs/cantle-marketing-app-split/handoffs/<task-id>.md`, never under `seeker-foundation/`, where ids like `1.1` and `3.1` already exist.
- Every Executor reads `.kiro/steering/marketing-app-split.md`. No card owns, creates, edits, reformats, stages, or reverts a User_Owned_Path (`app/(marketing)/**`, `app/globals.css`, brand assets). No card touches `app/page.tsx` or `app/layout.tsx`.
- No Executor writes to a database, runs `migrate:waitlist` with a real `DATABASE_URL`, or starts a dev server. The Planner owns runtime checks.
- Done_Gate per card: `bun run typecheck` and `bun run lint` pass, and `bun run format` runs before handoff. `bun test` is required only for 3.3*. Planner checkpoints also run `format:check` and `bun test`.

## Tasks

- [x] 0. Planner guardrails (landed with this spec)
  - `.kiro/steering/marketing-app-split.md` (always included), a "User-owned files" section in `seeker/AGENTS.md`, `app/(marketing)/` in `.prettierignore`, and per-spec handoff paths in `agent-workflow.md`, `execute-task/SKILL.md`, and `AGENTS.md`
  - _Requirements: 4.3, 4.4, 4.5_

- [x] 1. Wave 0: contracts, env, Proxy, docs (the four cards are file-disjoint and run together)
  - [x] 1.1 Env, `@neondatabase/serverless`, and the migration script
    - Goal: the dependency is pinned, `DATABASE_URL` reaches `serverEnv`, and `bun run migrate:waitlist` exists.
    - Add `"@neondatabase/serverless": "1.1.0"` (exact, no `^`/`~`) to `dependencies`, and the script `"migrate:waitlist": "bun scripts/migrate-waitlist.mts"`. Run `bun install`.
    - `lib/env/schema.ts`: add `DATABASE_URL: url.optional()` to `serverSchema`, with the comment from design.md "Env and dependencies". Change nothing else. It doesn't go in `clientSchema`.
    - `lib/env/server.ts`: add `DATABASE_URL: process.env.DATABASE_URL,` to the literal object. Without it, `serverEnv.DATABASE_URL` is always `undefined`.
    - `.env.example`: add `NEXT_PUBLIC_APP_HOSTNAME=` (client section) and `DATABASE_URL=` (server section), with the comments from design.md.
    - Create `scripts/migrate-waitlist.mts` as in design.md "Migration". It parses only `serverSchema.pick({ DATABASE_URL: true })`, never imports `lib/env/server.ts`, and uses the `@/` alias like the other scripts.
    - Read first: design.md ("Migration", "Env and dependencies"), `lib/env/schema.ts`, `lib/env/server.ts`, `.env.example`, `scripts/kamino-reserves-check.mts` (script style)
    - Owned: `package.json`, `bun.lock`, `lib/env/schema.ts` (the `DATABASE_URL` line only), `lib/env/server.ts` (the `DATABASE_URL` line only), `.env.example` (the two entries only), `scripts/migrate-waitlist.mts` (new)
    - Produces: `ServerEnv["DATABASE_URL"]: string | undefined`, `serverEnv.DATABASE_URL`, `bun run migrate:waitlist`, the `waitlist_signups` DDL
    - Acceptance checks:
      - [ ] `bun install` succeeds, and `package.json` has the exact pin with no range operator
      - [ ] `bun run typecheck`, `bun run lint` pass
      - [ ] `DATABASE_URL= bun run migrate:waitlist` prints the "not set" message and exits 1 before creating a client. Paste the output.
      - [ ] Don't run it with a real `DATABASE_URL`. The Planner runs it after the user approves.
    - _Requirements: 3.4, 5.1, 5.2, 5.3_

  - [x] 1.2 Waitlist contract: `lib/waitlist/schema.ts`
    - Goal: the shared request/response contract exists before the route and the form are built.
    - Implement the file exactly as in design.md "Contract": `WAITLIST_API_PATH`, `MAX_EMAIL_LENGTH`, `waitlistRequestSchema`, `WaitlistRequest`, `WaitlistSignup`, `WaitlistResponse`. It imports only `zod`, with no `server-only`, because the client form imports it.
    - Read first: design.md ("Contract" and its HTTP table), `lib/env/schema.ts` (zod 4 style in this repo)
    - Owned: `lib/waitlist/schema.ts` (new)
    - Produces: the exports above, with exactly those names and types
    - Acceptance checks:
      - [ ] `bun run typecheck`, `bun run lint` pass
      - [ ] A one-off `bun -e` shows that `"  Foo@Bar.COM "` parses to `"foo@bar.com"`, that `"a@b"` and a 255-character address fail, and that `website` is optional. Paste the output. Don't add a test file.
    - _Requirements: 2.3, 2.5, 2.7_

  - [x] 1.3 Hostname routing: `proxy.ts`
    - Goal: the app host root shows the waitlist, marketing-host App_Paths redirect to the app host, and everything else passes through.
    - Implement `proxy.ts` exactly as in design.md "Hostname routing". It exports only `proxy` and `config`, imports only from `next/server`, and keeps the matcher a string literal.
    - `next.config.ts`: replace the comment line "No proxy.ts: if one is added later, its matcher must exclude /ingest." with one saying `proxy.ts` handles hostname routing and its matcher excludes `/ingest`. Change nothing else in that file.
    - Read first: design.md ("Hostname routing", Facts table), `.kiro/steering/marketing-app-split.md`, `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md`, `next.config.ts`
    - Owned: `proxy.ts` (new), `next.config.ts` (that one comment line)
    - Consumes: the env var name `NEXT_PUBLIC_APP_HOSTNAME` and App_Paths `["/waitlist"]` (both fixed in design.md)
    - Produces: `proxy(request: NextRequest): NextResponse`, and `config.matcher`
    - Acceptance checks:
      - [ ] `bun run typecheck`, `bun run lint` pass
      - [ ] In a one-off `bun -e` (set `globalThis.AsyncLocalStorage` from `node:async_hooks` before importing `next/experimental/testing/server`), `unstable_doesMiddlewareMatch` with the exported `config` gives the include/exclude table in design.md's Facts row. Paste the output.
      - [ ] In the same script, calling `proxy(new NextRequest(url, { headers: { host } }))` gives:
        - `app.cantlefinance.xyz` + `/`: rewrite to `/waitlist`
        - `APP.cantlefinance.xyz:3000` + `/`: rewrite
        - `app.cantlefinance.xyz` + `/waitlist` and `/blog`: pass through (not a rewrite, no `location`)
        - `cantlefinance.xyz` + `/waitlist`: 307 to `https://app.cantlefinance.xyz/waitlist`
        - `www.cantlefinance.xyz` + `/waitlist/x?y=1`: 307 with path and query kept
        - `cantlefinance.xyz` + `/`, and `localhost:3000` + `/`: pass through
        - Paste the output.
      - [ ] No dev server. The Planner runs curl checks at the final checkpoint.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8_

  - [x] 1.4 Docs: Vercel domains and Postgres, the PostHog proxy note, the roadmap, tech.md, command lists
    - Goal: the user has written steps for domains, Postgres, and the env matrix. The roadmap lists this spec, and the steering and command lists match the new files.
    - Make every change listed in design.md "Docs". Append to vercel.md; don't rewrite its existing sections.
    - Never paste an env value. Use variable names only.
    - Read first: design.md ("Docs", "Security", Facts table), every owned file, `.kiro/steering/marketing-app-split.md`
    - Owned: `docs/integrations/vercel.md`, `docs/integrations/posthog.md`, `docs/roadmap.md`, `.kiro/steering/tech.md` (the pin row and layout lines only), `AGENTS.md` (the command list only), `README.md` (the command table only)
    - Acceptance checks:
      - [ ] vercel.md covers: the three hostnames on one project, Privy allowed origins, the Helius browser-key allowlist for both public hostnames, the Firewall rate-limit recommendation, the Marketplace Neon setup, `@neondatabase/serverless` 1.1.0, `migrate:waitlist` (only with the user's go-ahead), the Neon dev branch advice, and env matrix rows for `DATABASE_URL` and `NEXT_PUBLIC_APP_HOSTNAME`
      - [ ] posthog.md no longer says there's no `proxy.ts`
      - [ ] The roadmap has `## 7. cantle-marketing-app-split`, and spec 1 mentions the read-only table on the app host
      - [ ] tech.md stays under 150 lines, and `git diff seeker/AGENTS.md` shows no change inside the `nextjs-agent-rules` block
    - _Requirements: 5.4, 5.5_

- [x] 2. Checkpoint A (Planner)
  - Review the 1.1–1.4 handoffs. Rerun `bun run typecheck`, `bun run lint`, `bun run format:check`, and `bun test` on the merged tree. Confirm with `git status` that no User_Owned_Path changed. Tick the boxes, write `handoffs/checkpoint-A.md`, then commit `feat(marketing-app-split): wave 0 - env, waitlist contract, proxy, docs`, staging files by name.

- [x] 3. Wave 1: waitlist backend and page (file-disjoint, run together)
  - [x] 3.1 Waitlist backend: db client, route, event
    - Goal: `POST /api/waitlist` behaves exactly as in design.md's HTTP table.
    - `lib/waitlist/db.ts`: as in design.md "Storage". `import "server-only"` is the literal first line, the client is cached, the missing-URL error is thrown at call time, and it returns `true` only when a row was written.
    - `app/api/waitlist/route.ts`: as in design.md "Route". It exports only `POST = withServerMetrics("api/waitlist", handler)`. Log the error name and message only.
    - `lib/analytics/events.ts`: add `"waitlist"` to `FeatureArea`, the `waitlist_joined` entry, and its `EVENT_AREA` mapping (design.md "Event"). Change no other entry.
    - `.kiro/skills/add-analytics-event/SKILL.md`: add `"waitlist"` to the listed `FeatureArea` values.
    - Read first: design.md ("Storage", "Route", "Event", "Security"), `.kiro/steering/analytics.md`, `.kiro/skills/add-analytics-event/SKILL.md`, `lib/analytics/server.ts`, `lib/analytics/events.ts`, `app/api/spike/build/route.ts` (route style), the 1.1 and 1.2 files, and the `@neondatabase/serverless` typings in `node_modules`
    - Owned: `lib/waitlist/db.ts` (new), `app/api/waitlist/route.ts` (new), `lib/analytics/events.ts` (the three additions only), `.kiro/skills/add-analytics-event/SKILL.md` (that list only)
    - Consumes: `serverEnv.DATABASE_URL` (1.1); `waitlistRequestSchema`, `WaitlistResponse` (1.2); `captureServer`, `withServerMetrics` (existing, unchanged)
    - Produces: `insertWaitlistEmail(email: string): Promise<boolean>`, the `POST /api/waitlist` contract, and the `waitlist_joined` event
    - Acceptance checks:
      - [ ] `bun run typecheck`, `bun run lint` pass
      - [ ] Line 1 of `db.ts` is `import "server-only"`
      - [ ] Grep your diff: no `captureServer` or `console.*` call receives the email, the parsed data, the request body, or a raw error object
      - [ ] No database writes and no dev server. The Planner exercises the route at the final checkpoint.
      - [ ] The handoff names the consuming funnel (app-host `$pageview`, then `waitlist_joined`), per the add-analytics-event skill
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 3.1, 3.2, 3.3_

  - [x] 3.2 Waitlist page and form
    - Goal: `/waitlist` renders an accessible one-field form that talks to the route contract.
    - `app/(app)/waitlist/page.tsx` and `app/(app)/waitlist/waitlist-form.tsx`, as in design.md "Page and form", including the exact title, copy, messages, honeypot markup, `analyticsHeaders()` in the fetch, the disabled and `aria-busy` state, and the `aria-live` region.
    - Existing tokens, fonts, and `@/components/ui/button` only. No new dependency, component, color, or font. Don't create `app/(app)/layout.tsx` or any other file under `app/`.
    - Read first: design.md ("Contract", "Page and form"), `.kiro/steering/design.md`, `.kiro/steering/marketing-app-split.md`, `app/(dev)/spike/page.tsx` (import style), `components/ui/button.tsx`, `lib/analytics/client.ts` (`analyticsHeaders`), `lib/waitlist/schema.ts` (1.2)
    - Owned: `app/(app)/waitlist/page.tsx` (new), `app/(app)/waitlist/waitlist-form.tsx` (new)
    - Consumes: `WAITLIST_API_PATH`, `MAX_EMAIL_LENGTH`, `waitlistRequestSchema`, `WaitlistRequest`, `WaitlistResponse` (1.2), and the HTTP table in design.md
    - Acceptance checks:
      - [ ] `bun run typecheck`, `bun run lint` pass
      - [ ] Nothing imports from `app/(marketing)/`, and no file outside the two owned ones changed
      - [ ] The input has a visible label; errors set `aria-invalid` and are announced; the submit button disables while pending
      - [ ] The page's metadata title is exactly `Cantle waitlist`
    - _Requirements: 2.1, 2.8, 4.1, 4.2_

  - [ ]* 3.3 Proxy unit test (optional)
    - `proxy.test.ts` next to `proxy.ts`, using `bun:test`. Set `globalThis.AsyncLocalStorage` before dynamically importing `next/experimental/testing/server`. Cover the 1.3 matcher table and routing cases, so removing the `/ingest` exclusion fails a test.
    - Owned: `proxy.test.ts` (new)
    - Acceptance checks:
      - [ ] `bun test` passes (82 existing tests plus the new ones)
    - _Requirements: 1.1, 1.3, 1.5_

- [x] 4. Final checkpoint (Planner) — runtime checks 1–9 passed; database checks blocked pending the user's go-ahead
  - Review the 3.x handoffs, then rerun `bun run typecheck`, `bun run lint`, `bun run format:check`, and `bun test`.
  - Start `DATABASE_URL= bun run dev` as a background process, so no check can write a row. Then run these curls:
    1. `Host: app.cantlefinance.xyz`, `GET /`: the body has `<title>Cantle waitlist</title>`
    2. `Host: cantlefinance.xyz`, `GET /`: the placeholder root renders, not the waitlist
    3. `Host: cantlefinance.xyz`, `GET /waitlist?x=1`: `307`, `location: https://app.cantlefinance.xyz/waitlist?x=1`
    4. `localhost`, `GET /waitlist`: `200`, and `GET /`: the root page (pass-through)
    5. `Host: app.cantlefinance.xyz`, `GET /ingest/decide?v=3`: not a 307, and not the waitlist page
    6. `POST /api/waitlist` with `content-type: text/plain`: `400 {"ok":false}`
    7. `POST` JSON `{"email":"not-an-email"}`: `400 {"ok":false}`
    8. `POST` JSON `{"email":"honeypot-smoke@example.com","website":"x"}`: `200 {"ok":true}`. There's no database, so a 200 proves no insert was attempted.
    9. `POST` JSON `{"email":"no-db-smoke@example.com"}`: `500 {"ok":false}`, and the dev log shows name and message only
  - Stop the dev server, then run `bun run build`. Record any failure outside this spec's files (for example 20.3's SDK bundling) instead of fixing it.
  - Database checks, only after the user approves the target database:
    - Run `bun run migrate:waitlist` twice; both succeed.
    - With the database configured, `POST` `waitlist-smoke+<timestamp>@example.com` twice; both return `200 {"ok":true}`.
    - Exactly one row exists. Delete it.
    - Without approval, record these as blocked.
  - Write `handoffs/checkpoint-final.md` with every result. Confirm with `git status` that no User_Owned_Path changed. Tick the boxes, then commit `feat(marketing-app-split): wave 1 - waitlist backend and page`.
  - _Requirements: 6.1, 6.2, 6.3, 6.4_

## Notes

- Tasks marked `*` are optional.
- 1.1 is the only card that touches `package.json` or `bun.lock`.
- If a card needs a file it doesn't own or a contract change, it stops and files a blocker at `.kiro/specs/cantle-marketing-app-split/handoffs/<task-id>.md`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4"] },
    { "id": 1, "tasks": ["3.1", "3.2", "3.3"] }
  ]
}
```

```mermaid
flowchart LR
  T1_1["1.1 env + dep + migration"] --> T3_1["3.1 backend"]
  T1_2["1.2 contract"] --> T3_1
  T1_2 --> T3_2["3.2 page + form"]
  T1_3["1.3 proxy"] --> T3_3["3.3* proxy test"]
  T1_4["1.4 docs"]
```
