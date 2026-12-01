## Handoff FEAT-001

Shared-file edits + `lib/waitlist/host.ts`. Four commits on `marketing`,
nothing pushed. Full detail lives in `FEAT-001.json`'s `findings` field; this
is the short form.

- Files changed: `seeker/package.json`, `seeker/bun.lock`,
  `seeker/lib/analytics/events.ts`, `seeker/.env.example`,
  `seeker/lib/waitlist/host.ts` (new), `seeker/lib/waitlist/host.test.ts`
  (new), `seeker/proxy.ts`
- Done_Gate: typecheck ✅ · lint ✅ · test ✅ (107 passed, 0 failed, 8 files)
  · build ✅ · format:check ✅ (read-only; `bun run format` never run)
- Deviations from card: none
- Open questions: none

### Green baseline (untouched tree at 50fd0f9)

`bun run typecheck` exit 0 · `bun run lint` exit 0 · `bun test` 93 pass /
0 fail / 194 expect() calls across 7 files · `bun run build` exit 0, 12 static
pages. The 14 new `host.test.ts` cases are the entire test delta.

### Commits, in order

| | Commit | Files staged by name |
|---|---|---|
| 1 | `7ed1a35` chore(waitlist): pin resend and add the migration script entry | `package.json`, `bun.lock` |
| 2 | `a010894` feat(waitlist): catalog the four waitlist events | `lib/analytics/events.ts` |
| 3 | `77ffec5` chore(waitlist): document WAITLIST_SESSION_SECRET | `.env.example` |
| 4 | `da9c861` feat(waitlist): route waitlist.cantlefinance.xyz | `lib/waitlist/host.ts`, `lib/waitlist/host.test.ts`, `proxy.ts` |

### Dependency

`resend@6.32.1`, pinned bare. Five new lockfile package entries, all inside
resend's own transitive closure: `resend@6.32.1`, `postal-mime@2.7.6`,
`standardwebhooks@1.1.1`, `@stablelib/base64@1.0.1`, `fast-sha256@1.3.0`.
`@react-email/render` is an optional peer and is not installed. Nothing
outside that closure appeared, so Req 23.4 did not trigger.

### `proxy.ts` matcher

Unchanged, confirmed. The strings `matcher` and `ingest` appear nowhere in
`git diff HEAD~4 -- proxy.ts`. The diff is three hunks: the two-symbol import,
the Req 2.3a header-comment amendment (the only pre-existing line this FEAT
removes, anywhere), and the new waitlist branch placed after the app-host
branch. Both existing host branches, `MARKETING_HOSTS`, `APP_PATHS` and
`APP_HOME` are byte-identical.

### Hard stops

Both held. No migration, no ad-hoc query, no read against `DATABASE_URL`. No
mail sent; `lib/email/` does not exist yet. `.env.local` was never read.

### Notes for later FEATs

- `lib/env/server.ts` was not edited (design A5 / Req 22.2). The new vars get
  parsed in `lib/waitlist/config.server.ts`.
- `host.test.ts` drives every env-dependent assertion through cache-busted
  re-imports (`./host.ts?<tag>` held in a variable so `tsc` does not resolve
  it, cast to `typeof import("@/lib/waitlist/host")`), setting or deleting
  `NEXT_PUBLIC_WAITLIST_HOSTNAME` and restoring it in `afterAll`. This matters
  because `bun test` loads `.env.local`, so asserting the default host off the
  statically imported module would be machine-dependent. The re-import trick
  is confirmed working under bun 1.3.11.
- Machine note: the interactive zsh profile wraps `git`, `cat`, `grep` and
  `ls`. Call `/usr/bin/git` and `/bin/cat` directly, and redirect long gates
  to a log file and poll rather than running them in the foreground.
