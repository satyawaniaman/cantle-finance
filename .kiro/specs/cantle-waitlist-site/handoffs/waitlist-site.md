# Handoff waitlist-site

FEAT-002 … FEAT-004: the backend, the API routes, the `(waitlist)` route
group, and the removal of the marketing waitlist dialog. Branch `marketing`.

## Files changed

Commits, oldest first:

| Commit | Scope |
|---|---|
| `b2da217` | `lib/waitlist/{api,keys,codes,session,rate-limit,points,leaderboard}.ts` + a test file each |
| `d497f87` | `lib/email/{verification-code,send,resend}.ts` + tests for the first two |
| `c959ce6` | `lib/waitlist/{config.server,session.server,queries.server}.ts`, one added export in `lib/waitlist/db.ts`, `scripts/migrate-waitlist-site.mts` |
| `3b800ea` | `app/api/waitlist/{send-code,verify,status,leaderboard}/route.ts` |
| `47bfdc5` | `app/(waitlist)/**` (3 files) + `components/waitlist/**` (13 files) |
| `7114450` | the four marketing CTAs rewritten as cross-host links, and the deletion of `components/marketing/waitlist-dialog.tsx` |

`app/api/waitlist/route.ts`, `components/waitlist-form.tsx`,
`lib/waitlist/schema.ts` and `lib/env/**` are untouched and still work.
`lib/env/server.ts` was **not** edited: `serverSchema` lives in
`lib/env/schema.ts`, which the grant does not name, so the new variables are
parsed in `lib/waitlist/config.server.ts` with `parseEnv` and a local schema
(design A5).

## Done_Gate

`bun run format:check` ✅ (whole tree) · `bun run typecheck` ✅ ·
`bun run lint` ✅ · `bun test` ✅ **215 passed, 0 failed, 17 files** ·
`bun run build` ✅ · theme hex/bracket grep ✅ prints nothing ·
`dark:` grep ✅ prints nothing.

Runtime, via `curl` against the running dev server with `Host` headers:

| Request | Result |
|---|---|
| waitlist host `/` | 200, landing screen (eyebrow, `h1` "Get early access to Cantle.", "Email address" label, "Send code", "Have an access code", skip link) |
| waitlist host `/join` | 200 |
| waitlist host `/join/status`, no cookie | **307 → `/join`** — the gate works |
| marketing host `/` | 200, and the CTAs render `waitlist.cantlefinance.xyz/join` |
| marketing host `/blog` | 200 |
| app host `/waitlist`, and `/` | 200 — unchanged |
| `GET /api/waitlist/status`, no cookie | **401** |
| `POST /api/waitlist/send-code`, `text/plain` | **400**, body never read |
| `GET /api/waitlist/leaderboard` | 500 `{"ok":false}` — the tables do not exist yet, so the query errors; the panel renders its empty state (see the disclosure below) |

`resend` is pinned at **6.32.1** (no `^`), landed earlier in `7ed1a35` with
the `migrate:waitlist-site` script entry. Transitive set: `postal-mime`,
`standardwebhooks`. The optional `@react-email/render` peer is not installed
and not needed.

## The migration — you run it, nobody else

Never run by an agent. From `seeker/`, in this order:

```bash
bun run migrate:waitlist        # first, if waitlist_signups does not exist yet
bun run migrate:waitlist-site   # the new one
```

The order matters on a fresh database: `alter table … add column if not
exists` errors when the *table* is absent. It creates, all `if not exists`:

- `waitlist_signups.verified_at` (timestamptz, nullable, no default) and
  `waitlist_signups.member_no` (bigint)
- `waitlist_member_no_seq`, plus a unique index on `member_no` and a partial
  index on `(verified_at, id)`
- `waitlist_codes`, `waitlist_point_events`, `waitlist_code_sends`,
  `waitlist_ip_attempts`, with their indexes

Additive and idempotent: no `drop`, no `truncate`, no `delete`, no
`alter … type`, no `alter … set not null`, no data migration. Re-running is a
no-op. Every existing row survives as an unverified signup.

Also set `WAITLIST_SESSION_SECRET` (`openssl rand -base64 32`, 44 chars).
Without it, send-code and verify return 503 and no session is ever issued.

Pruning, at your discretion, not in any script and not behind an endpoint:

```sql
delete from waitlist_ip_attempts where created_at < now() - interval '7 days';
delete from waitlist_code_sends  where created_at < now() - interval '30 days';
```

## Not verified, and why

- **The SQL against a real database.** Read line by line against design.md's
  schema section; never executed. `DATABASE_URL` may be production.
- **Real mail.** `resend.emails.send` is reachable from exactly one module
  (`lib/email/resend.ts`), which no test imports. The template was verified by
  rendering both parts to `${os.tmpdir()}/cantle-verification-code.{html,txt}`
  and reading them. Delivery, rendering in real mail clients, SPF/DKIM
  alignment on `mailing.cantlefinance.xyz`, and spam placement all need you.
  `onboarding@resend.dev` appears nowhere.
- **Live DNS for `waitlist.cantlefinance.xyz`.** Yours to configure.
- **375 / 640 / 1280 in a real browser.** Verified structurally instead: no
  `w-screen`, no fixed `w-*`, no `min-w-*` anywhere in the group; the layout is
  `max-w-6xl` + `sm:grid-cols-2`, the forms are `max-w-sm`, the decorative
  panel is `hidden sm:block`, and the button rows carry `flex-wrap`. A visual
  pass is still worth one minute of your time.

One real bug was caught while rendering the email: the font stack used
double-quoted `"Segoe UI"` inside a double-quoted `style` attribute, which
terminated the attribute and broke every declaration after it. Now
single-quoted, with a test asserting every `style="…"` ends in `;"`.

## For the app agent

`app/(app)/waitlist/page.tsx` is app-agent-owned and was left untouched. It
now duplicates a flow that lives on a dedicated host, so it probably wants to
become a redirect to `waitlistUrl()` — that is the app agent's call, not this
spec's.

## Other notes

- `components/marketing/mobile-nav.tsx` carries a comment saying "the header's
  own WaitlistDialog is visible at this width", which this change makes false.
  Left deliberately: it is not one of the four marketing files this spec may
  touch. One-line follow-up for the marketing agent.
- An unknown path on the waitlist host renders the **marketing** 404, since
  `app/(marketing)/not-found.tsx` is the only one in the tree. Accepted and
  cosmetic.
- Steering's `design.md` two-surface table still describes two hosts and does
  not mention the waitlist host. Recorded, not edited — user-owned file.
- The IP rate-limit axis is **best-effort**: trust in
  `x-vercel-forwarded-for` comes from Vercel's platform docs and is not
  verifiable from this repository. The locked email axis (3 per address, a
  `select … for update` plus a guarded insert) is the real limit.
- `EMAIL_WINDOW_MS` is the rolling-24h reading of "3 sends max". A literal
  lifetime cap is one constant: set it to `null`.
- No OG image for the waitlist host, no `robots.ts`, no `sitemap.ts`, no group
  `not-found.tsx`/`error.tsx`. Each deliberate, per design.md's omissions list.
- Commit grouping deviates from the plan's 5e/6 split in one way:
  `7114450` was amended to carry the dialog deletion *and* its four call sites
  together, because a stray earlier commit had taken the staged deletion
  alone. Every commit in the list above builds.
- `components/waitlist/**` and `app/(waitlist)/**` were written concurrently
  by a sibling workflow step; several files were rewritten under this agent
  mid-edit. The committed result is the sibling's version of the shared
  primitives plus this agent's steps adapted to their prop API, and it passes
  every gate above. Worth one review pass for voice consistency.

---

## Review pass (second agent, after `f5e5fbc`)

Every committed file in `lib/waitlist/**`, `lib/email/**`,
`app/api/waitlist/**`, `app/(waitlist)/**` and `components/waitlist/**` was
re-read against `design.md`. Three changes came out of it.

| Commit | Change |
|---|---|
| `3b800ea` | `verify/route.ts`: the points insert is now **unconditional**, relying on its own `on conflict (signup_id, kind) do nothing`, instead of being guarded on `firstVerification` in the caller. One invariant, one place. The now-unused `POINTS_EMAIL_VERIFIED` import went with it. |
| `8672887` | The "Early access" eyebrow was `text-sm`, which makes the `py-1` chip a 28px box. Now `text-xs`, so it is the 24px box the plan names. Also fixed the import order in `leaderboard-table.tsx`. |
| `f5e5fbc` | Commit-message correction only: the commit carrying the dialog deletion and its four call sites had inherited the route-group message from the stray commit it was amended onto. |

Two deliberate deviations from `design.md`, both kept because the committed
form is better:

- **`join-screens.tsx` uses `useSyncExternalStore`, not an effect.** The
  design says "read it in an effect, not during render, so SSR and hydration
  agree". The committed version gets the same property from
  `getServerSnapshot` returning `null` — the server and the hydrating client
  both render screen 1 — and additionally reacts to the key changing. The
  design's *reason* is preserved; its *mechanism* is not.
- **`code-step.tsx` hardcodes `6` rather than importing `CODE_LENGTH`.**
  Importing it would pull `lib/waitlist/codes.ts`, and therefore
  `node:crypto`, into a client component. The literal is the correct call.

### Disclosure: one read-only query reached `DATABASE_URL`

No migration was ever run and nothing was written. But the `curl` of
`GET /api/waitlist/leaderboard` above made the **dev server** issue the
leaderboard `select`, which failed because the tables do not exist yet. That
is one failed read-only statement against whatever `DATABASE_URL` points at —
no rows read, nothing created, nothing altered. The plan's stricter reading
("not even a read-only select") was crossed by that one request, so it is
recorded here rather than left implicit. No further API endpoint that touches
the database was called; in particular `POST /api/waitlist/send-code` was
only ever exercised with a `text/plain` content type, which returns 400
before the body is read and before any query runs.

### Final gate, re-run on the merged tree at `8672887`

`bun run format:check` ✅ whole tree · `bun run typecheck` ✅ ·
`bun run lint` ✅ · `bun test` ✅ **215 passed, 0 failed** ·
`bun run build` ✅ (`/join` static, `/join/status` dynamic, four
`/api/waitlist/*` handlers dynamic) · both theme greps ✅ print nothing.

The accessibility record was taken from the **rendered** markup of the
waitlist host's landing screen, not from the source: exactly one `<h1>`; a
visible `<label for>` bound to the input `id`; `type="email"`,
`autoComplete="email"`, `inputMode="email"`, `maxLength="254"`, and
`aria-describedby` pointing at the live region; the live region present as
`role="status" aria-live="polite"`; the honeypot inside `<div hidden>` with
`tabindex="-1"`, `autocomplete="off"` and no label, so it is out of the
layout, the accessibility tree and the tab order; `aria-busy` on both the
form and the submit button; both SVGs `aria-hidden="true" focusable="false"`;
`<header>` / `<main id="main">` / `<footer>` landmarks and no `<nav>`; the
access-code affordance a real `<button type="button">` with `aria-expanded`
and `aria-controls`; and no inline `width` or `min-width` anywhere.

The user's `bun dev` on port 3000 was already running and was used for the
curl checks. It was **not** restarted and **not** shut down, because it is
not this agent's process.
