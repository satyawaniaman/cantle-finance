# Final checkpoint — Wave 1

Reviewed handoffs 3.1 and 3.2. Both landed clean on the first pass. No blockers.

## Gate on the merged tree

typecheck ✅ (exit 0) · lint ✅ (exit 0) · format:check ✅ · `bun test` ✅ 82 pass / 0 fail · **`bun run build` ✅ (exit 0)**

Build output registers both new routes and the Proxy:

```
Route (app)
┌ ○ /                     ├ ○ /_not-found
├ ƒ /api/spike/build      ├ ƒ /api/waitlist
├ ○ /spike                └ ○ /waitlist

ƒ Proxy (Middleware)
```

No build failure outside this spec's files. (Wave 6 of `seeker-foundation` already resolved the klend-sdk bundling issue via `serverExternalPackages`, so nothing was outstanding to record here.)

`git status` on the User_Owned_Paths returned nothing across both waves — no user-owned file was touched.

## Runtime checks — all 9 passed

Run against `DATABASE_URL= NEXT_PUBLIC_APP_HOSTNAME= bun run dev`, so **no check could write a row**. Real output:

| # | Check | Result |
|---|---|---|
| 1 | app host `GET /` | `200`, body contains `<title>Cantle waitlist</title>` ✅ |
| 2 | marketing host `GET /` | `<title>Cantle</title>`, zero matches for "Join the Cantle waitlist" ✅ |
| 3 | marketing host `GET /waitlist?x=1` | `307`, `location: https://app.cantlefinance.xyz/waitlist?x=1` (path **and** query preserved) ✅ |
| 4 | `localhost` `GET /waitlist` / `GET /` | `200` / `<title>Cantle</title>` — pass-through ✅ |
| 5 | app host `GET /ingest/decide?v=3` | `200`, not a 307, not the waitlist ✅ |
| 6 | `POST` with `content-type: text/plain` | `400 {"ok":false}` ✅ |
| 7 | `POST` `{"email":"not-an-email"}` | `400 {"ok":false}` ✅ |
| 8 | `POST` honeypot (`website` filled) | `200 {"ok":true}` — a 200 with no database proves no insert was attempted ✅ |
| 9 | `POST` valid email, no database | `500 {"ok":false}` ✅ |

Check 1 is the one that proves the whole split works end to end: the `Host` header alone turned `/` into the waitlist page, with no URL change.

### Two corroborating details from the dev log

- The 500 logged exactly `[waitlist] insert failed: Error: DATABASE_URL is not configured` — error **name and message only**, no stack, no body, no email.
- Grepping the full dev log for `no-db-smoke`, `honeypot-smoke`, and `example.com` returned **zero matches**. No submitted address reached a log line, which is the spec's central PII rule.
- The request timings independently confirm the matcher: `GET /waitlist` logs `proxy.ts: 1.0ms`, while every `POST /api/waitlist` logs no proxy timing at all — so `/api` really is excluded, not merely passed through.

## Database checks: BLOCKED (not skipped)

Per `.kiro/steering/marketing-app-split.md`, nothing writes rows without the user's go-ahead, and `DATABASE_URL` in `seeker/.env.local` points at a live Neon database that may be production. So these remain undone **by design**, and the table does not exist yet:

- [ ] `bun run migrate:waitlist` twice (both should succeed — it's idempotent)
- [ ] `POST waitlist-smoke+<timestamp>@example.com` twice, both `200 {"ok":true}`
- [ ] Confirm exactly one row, then delete it

Until the first of these runs, a real signup on the deployed app would hit the `500` path, because `waitlist_signups` doesn't exist. **This is the one thing standing between the current tree and a working public waitlist.** Recommended: create a Neon dev branch, point `.env.local` at it, and run the migration there first — the procedure is written up in `docs/integrations/vercel.md`.

## Deviations accepted

- **3.2** didn't import `WaitlistResponse` even though the card lists it under Consumes. The form branches on `res.status`, per design.md's own "the status code carries the reason". Reading `body.ok` would add a branch the HTTP table never produces. Accepted.
- **3.1** added an explicit `NeonQueryFunction<false, false>` return type and replaced design.md's "confirm this type name" placeholder with the confirmed finding (exported at `index.d.ts:817`; `neon()` defaults both params to `false`). Accepted — it resolves an open question rather than changing a contract.
- **3.3\*** (the optional `proxy.test.ts`) was **not** done, per the user's fast-track instruction to minimize testing. The routing behavior is covered by 1.3's 25 in-process checks and checkpoint items 1–5 above, but none of that is a regression guard: nothing will fail if someone later drops the `/ingest` exclusion from the matcher. Worth picking up when the pace allows.

Committed as `feat(marketing-app-split): wave 1 - waitlist backend and page`.
