# Implementation Plan: Cantle waitlist site

> **Superseded (2026-10-29).** The waitlist host and the waitlist UI are
> retired at launch. The steering exception this spec relied on is replaced
> by `.kiro/steering/single-app.md`. `lib/waitlist/` points and leaderboard
> logic may be reused for Rewards. Kept for history only.

Spec `cantle-waitlist-site`. Source of truth: `design.md` (APPROVED —
`design-review.json` carries `"verdict": "APPROVED"`, 0 HIGH / 0 MEDIUM /
5 NIT) and `requirements.md` (28 requirements, including the design-review
amendments 2.3a / 4.2 / 6.2).

This plan sequences the approved design. It does not re-decide architecture.
Every claim below is grounded in a file read during planning; where planning
could not verify something, it says so.

All commands run from `seeker/`.

---

## The two hard stops — these outrank every gate

1. **NEVER execute a database migration.** Not `bun run migrate:waitlist`,
   not `bun run migrate:waitlist-site`, not `bun scripts/migrate-*.mts`, not
   an ad-hoc `psql`/`neon` query, not a "read-only" `select` against
   `DATABASE_URL`. `DATABASE_URL` may point at production. The new migration
   script is **written, typechecked, and read — never run.** Creating the
   tables is the user's call, run by the user.
2. **NEVER send mail.** `resend.emails.send` is reachable from exactly one
   module (`lib/email/resend.ts`), which carries `server-only` and which **no
   test imports**. Verification is a stubbed `SendFn` plus rendering the HTML
   and text parts to a file under `os.tmpdir()`. No third-party address, not
   even "a quick check", not even the account owner's address.

If either stop would have to be crossed to make a gate pass, **stop and file
a blocker** at `.kiro/specs/cantle-waitlist-site/handoffs/<task-id>.md`.
Do not cross it.

A third, structural stop worth stating because it is easy to trip: under bun,
`import "server-only"` is a bare `throw` (`node_modules/server-only/index.js`).
So **no `bun test` file may import, directly or transitively, any module that
imports `server-only`.** That is why every `*.server.ts` module in this plan
has no test file, and every tested module is free of `server-only`.

---

## Ownership boundaries (Req 2, `marketing-app-split.md`)

**Freely create / edit / delete / format / stage:**
`app/(waitlist)/**`, `components/waitlist/**`, `app/api/waitlist/**` (new
subdirectories only — see below), `lib/waitlist/**`, `lib/email/**`,
`scripts/migrate-waitlist*.mts`, `.kiro/specs/cantle-waitlist-site/**`.

**Shared files — additive only, each in its own commit:**

| File | Permitted change |
|---|---|
| `package.json` / `bun.lock` | the pinned `resend` dependency + one `migrate:waitlist-site` script entry |
| `lib/analytics/events.ts` | new `EventMap` keys + their `EVENT_AREA` entries + retired-comment blocks |
| `.env.example` | `WAITLIST_SESSION_SECRET` (name, empty value, comment) |
| `proxy.ts` | the waitlist-host branch, the `host.ts` import, and the Req 2.3a header-comment amendment |

**`lib/env/server.ts` is NOT edited.** The task brief lists it as a shared
file needing its own commit; the approved design (A5, Req 22.2) resolves that
to *no edit at all* — `serverSchema` lives in `lib/env/schema.ts`, which the
grant does not name, so adding a variable there would touch an ungranted
file. The new env vars are parsed in `lib/waitlist/config.server.ts` with
`parseEnv` plus a local zod schema, the pattern `scripts/migrate-waitlist.mts`
and `lib/analytics/server.ts` already use (both read this pass). Req 2.4 also
lists `lib/env/server.ts` as untouchable. **The shared-file commit rule for it
is vacuous: there is no commit, because there is no edit.**

**Never touch, stage, revert, or reformat** (Req 2.4): `app/globals.css`,
`app/layout.tsx`, `app/providers.tsx`, `app/(app)/**`, `components/ui/**`,
`components/waitlist-form.tsx`, `components/theme-provider.tsx`,
`next.config.ts`, `components.json`, `tsconfig.json`, `lib/env/schema.ts`,
`lib/env/client.ts`, `lib/env/server.ts`, root-level brand files,
`public/brand/**`.

**`app/(marketing)/**` and `components/marketing/**`:** touched for exactly
one purpose — the dialog removal in step 19. Five files, no more:
`site-header.tsx`, `hero.tsx`, `waitlist-band.tsx`,
`app/(marketing)/blog/[slug]/page.tsx`, and the deletion of
`waitlist-dialog.tsx`. `components/marketing/mobile-nav.tsx` carries a
comment that this change makes false ("the header's own WaitlistDialog is
visible at this width" — read this pass); **leave it alone** and list it in
the handoff as a follow-up for the marketing agent. Req 24.8 makes editing it
the violation.

`app/api/waitlist/route.ts` and `components/waitlist-form.tsx` keep working
unchanged (Req 11.12, 24.6). `lib/waitlist/schema.ts` is inside the grant but
treated as **read-only by choice** — both of those depend on it.

**No dependency other than `resend`** (Req 2.7, 23.1). No shadcn CLI run. If
another package looks necessary, file a blocker.

---

## Git discipline

- Branch **`marketing`** only. Verified checked out this pass
  (`git branch --show-current` → `marketing`;
  HEAD `50fd0f9 chore: grant cantle-waitlist-site ownership of the waitlist stack`).
  Never commit to `foundation`. Never push `main`. Never force-push. Never
  push at all unless the user asks.
- **Stage files by name.** Never `git add -A`, never `git add .`, never
  `git add -u`. The parallel app agent shares this tree.
- Never run `git checkout`, `git restore`, or `git stash` on a user-owned
  path. There is no sanctioned way to undo a write to one, which is why
  step 20 scopes the formatting write instead of cleaning up after it.
- Never `git commit --amend` a commit that is already in the ordered list
  below; add a new commit instead.
- One commit per numbered commit heading, in the stated order. Each leaves
  the branch buildable.

### Deviation from `design.md`'s commit table, stated plainly

`design.md` lists six commit groups. This plan keeps all six, in order, and
splits **group 5 only** (the feature body) into five buildable commits,
because it spans roughly 40 new files and each implementation step must be
able to commit its own work. Grounds: group 5 touches **no shared file**, so
splitting it cannot widen a conflict surface; and the design marks group 6
"**must be one commit**" while placing no such constraint on group 5.
Nothing moves between groups, and the two atomicity rules the design does
state are preserved exactly — `lib/waitlist/host.ts` lands in the same commit
as `proxy.ts`, and the dialog deletion lands in the same commit as its four
call sites.

Resulting order: 1, 2, 3, 4 (design groups 1–4), then 5a–5e (design group 5),
then 6 (design group 6).

---

## Gate commands

| Gate | Command | When |
|---|---|---|
| Typecheck | `bun run typecheck` | every step |
| Lint | `bun run lint` | every step |
| Unit tests | `bun test` | every step that adds or changes a `*.test.ts` |
| Build | `bun run build` | commits 1, 4, 5e, 6, and the final gate |
| Format (write) | the **scoped** `bunx prettier --write` list in step 20 | once, before handoff |
| Format (check) | `bun run format:check` | final gate, read-only |
| Theme | the `/usr/bin/grep` gate in step 20 | final gate |

**`bun run format` is never run.** Its glob is `**/*.{ts,tsx,mts}`, which
covers `app/(marketing)/**`, `app/layout.tsx`, `app/providers.tsx`,
`components/ui/**`, `components/waitlist-form.tsx`, and `lib/env/**` — all
paths Req 2.4/2.5 forbid this spec from reformatting, and all paths the only
available cleanup (`git checkout`/`restore`/`stash`) is forbidden on.
`.prettierignore` no longer excludes `app/(marketing)/` (read this pass), so
the risk is real, not theoretical.

A gate failure that originates **outside** this spec's owned files is
recorded in the handoff, not fixed (Req 2.6, 28.8).

---

## Carried-forward constraints (apply to every step)

**Security controls.** Codes are 6 decimal digits from
`node:crypto.randomInt(0, 1_000_000)` — CSPRNG, no modulo bias, leading zeros
reachable and preserved by `padStart`, stored and compared as strings.
Digests are `HMAC-SHA256(code_key, code)` — keyed, so a database leak is not
a rainbow table. Comparison is `timingSafeEqual` over two 32-byte digests,
behind a length guard. The plaintext code exists only in a request-local
variable and the email body: never in the database, a log line, an analytics
property, a response body, or a committed fixture. Codes expire 10 minutes
after issue against the **Postgres** clock, are capped at 5 verify attempts
then burned, are single-use via a guarded `update … where consumed_at is
null`, and a new issue burns any outstanding code for that signup.

Sessions are a signed (not encrypted) `v1.<payload>.<sig>` token carrying
`{ sub, exp }` only — `sub` is `waitlist_signups.id`, never an email, never
the published ordinal. `verifySession` returns `null` on every failure and
never says which. The cookie is `httpOnly`, `secure`, `sameSite: "lax"`,
`path: "/"`, explicit `maxAge`, and **no `domain`**.

One secret, `WAITLIST_SESSION_SECRET`, HKDF-split into three domain-separated
32-byte keys (`code`, `session`, `ip`). Every missing secret **fails closed**
with an explicit status — never a weaker mode, never a development fallback,
never "pretend it sent".

Rate limiting is durable in Postgres on two axes. Email axis: 3 sends per
address per rolling 24h, enforced by `sql.transaction([lockSignup,
reserveSend])` — a `select … for update` row lock plus a guarded
`insert … select … where (count) < $3 returning id`; reserve-then-release, so
a Resend failure deletes the reservation and restores the quota. IP axis: 10
attempts per hour, `sql.transaction([countIpWindow, insertIpAttempt])` —
**count first**, so neither axis counts the request under evaluation and one
`isOverCap(count, cap) === count >= cap` means one thing on both. The IP key
is `x-vercel-forwarded-for` → `x-real-ip` → `x-forwarded-for` **rightmost
entry** → the shared `"unknown"` bucket, then HMAC'd with the `ip` key before
it touches the database. Reading `x-forwarded-for` leftmost is spoofable and
is the bug a named test exists to catch. No endpoint resets a counter.

Non-enumeration: screen 1 treats **429 exactly like 200**; wrong code and
no-outstanding-code collapse to one `invalid`; every 401 body is
byte-identical; the 429 body carries no remaining count and no membership
hint. CSRF posture is the JSON-only content-type check plus
`sameSite: "lax"`, stated and deliberate — no CSRF token, no CORS header.

**Emails never leave Postgres.** No email, or anything derived from one, in a
PostHog property, a log line, a response body, a URL, a query string, a
redirect target, or the leaderboard pseudonym. Error logging is
`error.name` + `error.message` only — never the error object, never the body.
Secrets are referenced by variable name; `.env.example` carries names with
empty values. Never read, print, or commit `.env.local`. The one
qualification, already reconciled in the design: the normalized address sits
in per-tab `sessionStorage` under `seeker:waitlist:email` for one tab's
lifetime, which is none of Req 21.1–21.6's six channels.

**Locked theme (Req 25).** Semantic utilities only. **No raw hex and no
arbitrary bracket value** (`bg-[...]`, `rounded-[Npx]`, `text-[...]`,
`[&_svg]:...`) in any `.ts`/`.tsx` this spec owns — the email template is the
single sanctioned exception (Req 17.5), and `lib/email/` is excluded from the
grep gate's scope for exactly that reason. **No `dark:` anywhere**, no theme
toggle, no `next/font`, no change to `app/layout.tsx`. `forcedTheme="light"`
on the root provider (verified in `components/theme-provider.tsx`) is what
makes the light surface automatic with zero theme code. Radius from the scale
(`rounded-lg` / `rounded-md` / `rounded-sm`). 8px spacing, with the two named
half-steps `py-1` (eyebrow chip) and `h-9` (inputs, matching
`components/waitlist-form.tsx`). Text on violet is `text-primary-foreground`,
never white. Every full-bleed container repeats `bg-background`.

**Accessibility (Req 26).** Visible `<label>` bound by `htmlFor`/`id` on
every input including the code field. Errors set `aria-invalid` and land in a
`<p role="status" aria-live="polite">` that is **always in the DOM**.
Visible keyboard focus everywhere (`focus-visible:ring-3
focus-visible:ring-ring/50`). Exactly one `<h1>` per screen, no skipped
level. `<header>`/`<main id="main">`/`<footer>` landmarks, skip link first
focusable. The leaderboard is a real `<table>` with `<caption>`, `<thead>`,
`<tbody>`, `<th scope="col">`. Decoration is `aria-hidden="true"` +
`focusable="false"`. No colour-only state. Buttons `disabled` + `aria-busy`
while pending. One code `<input>`, not six boxes, so paste works in one
action. **Verification is reading the rendered markup with a written record**
— there is no DOM test tooling installed (no jsdom, no `@testing-library/*`)
and none is added.

**Migration is additive and idempotent.** Every statement is `create table if
not exists`, `alter table … add column if not exists`, `create sequence if
not exists`, or `create [unique] index if not exists`. No `drop`, no
`truncate`, no `delete`, no destructive `alter`, no data migration. Every row
that exists today survives as an unverified signup: `verified_at` nullable
with no default, `member_no` unset. Re-running is a no-op.

**Analytics is catalog-first and additive.** Four new `EventMap` keys and
four new `EVENT_AREA` entries, all mapping to the existing `"waitlist"`
`FeatureArea` member. **`FeatureArea` is not widened** (Req 27.4) and
`blog_post_viewed` is not touched. No existing entry is changed or removed.
No property carries an email, a masked email, a hash, a position, a member
id, or an ordinal. The three retired dialog declarations stay declared with a
comment.

**No referral mechanic of any kind. No Telegram, no bot. No marketing
dialog. "Have an access code? →" is UI only.** Points accrue for email
verification and nothing else.

---

## Preflight

- [ ] 1. Confirm the working state before writing any code.
      `git branch --show-current` is `marketing`; `git status --porcelain`
      shows only `.kiro/specs/cantle-waitlist-site/` (this spec's own
      documents). `.kiro/specs/cantle-waitlist-site/handoffs/` exists. Do not
      create a worktree and do not check out another branch.
      Files: none.
      Verify: `bun run typecheck && bun run lint && bun test && bun run build`
      all pass on the untouched tree — this is the green baseline every later
      step is measured against. Record the baseline in the handoff.

---

## Commit 1 — the one new dependency

- [ ] 2. Install `resend`, pinned exactly, and add the migration script entry.
      Run `bun add resend`, then **edit `package.json` to strip the `^`** so
      the entry is a bare version (`tech.md` pins every dependency; no `^`,
      no `~`). Add `"migrate:waitlist-site": "bun scripts/migrate-waitlist-site.mts"`
      to `scripts`, after the existing `migrate:waitlist` line. Nothing else
      in either file changes. `design.md` A6 recorded `6.32.1` as current at
      design time with two transitive dependencies (`postal-mime`,
      `standardwebhooks`) and an **optional** `@react-email/render` peer that
      is not installed and not needed — re-resolve at install time, pin
      whatever is current, and **record the pinned version plus the full
      lockfile package delta in the handoff** (Req 23.3).
      Files: `seeker/package.json`, `seeker/bun.lock`
      Verify: `bun run typecheck && bun run lint && bun run build` pass. Then
      `bun pm ls | grep -i resend` lists the pinned version and no unexpected
      extra package beyond the recorded transitive set. If any package other
      than `resend` and its own transitive dependencies appears, **stop and
      file a blocker** (Req 23.4).
      Commit (stage by name): `chore(waitlist): pin resend and add the migration script entry`

---

## Commit 2 — the analytics catalog

- [ ] 3. Add the four waitlist events to `lib/analytics/events.ts`, additively.
      Four `EventMap` keys — `waitlist_code_requested { outcome: "sent" |
      "rate_limited" | "invalid" | "unavailable" | "error" }`,
      `waitlist_code_verified { first_verification: boolean }`,
      `waitlist_verify_failed { reason: "invalid" | "expired" | "locked" |
      "invalid_format" | "unavailable" }`, and
      `waitlist_leaderboard_viewed { rows_shown: number }` — plus four
      `EVENT_AREA` entries, all `"waitlist"`. Add the retired-comment block
      above `waitlist_dialog_opened` (its `EventMap` entry), above its
      `EVENT_AREA` entry, and above the `WaitlistTrigger` type: all three
      **stay declared** (Req 24.5) because the grant is additive-only.
      **Do not widen `FeatureArea`** and **do not touch `blog_post_viewed`**
      or its placeholder `"system"` mapping — both belong to other agents.
      Append new keys at the end of the existing `// Waitlist` block so no
      existing line reflows under `printWidth: 80`.
      Files: `seeker/lib/analytics/events.ts`
      Verify: `bun run typecheck` passes — `EVENT_AREA` is typed
      `Record<EventName, FeatureArea>`, so a key added to `EventMap` without a
      matching mapping is a compile error, which is the whole catalog-first
      enforcement. `bun run lint` passes. `git diff lib/analytics/events.ts`
      shows **additions only**: no deleted or reflowed pre-existing line. If
      the diff shows a reflow, revert that hunk by re-editing (not by
      `git checkout`) and file a blocker if it cannot be avoided.
      Commit: `feat(waitlist): catalog the four waitlist events`

---

## Commit 3 — the one new environment variable

- [ ] 4. Document `WAITLIST_SESSION_SECRET` in `.env.example`, additively.
      Append to the `# --- Server only ---` block, after `WAITLIST_EMAIL_FROM`:
      the name, an empty value, and a comment stating it is 32 random bytes
      base64 (`openssl rand -base64 32` → 44 characters), that it is required
      for the waitlist site, and that without it verification returns 503 and
      no session is ever issued. `RESEND_API_KEY`,
      `WAITLIST_EMAIL_FROM`, and `NEXT_PUBLIC_WAITLIST_HOSTNAME` are **already
      present** (verified this pass) — do not re-add or reword them. Carry no
      real secret value into the file.
      Files: `seeker/.env.example`
      Verify: `bun run build` passes with the variable unset — the config is
      read inside handlers, never at module scope, so an unset secret is a
      runtime 503, not a build failure. `bun run format:check` is unaffected
      (the glob is `.ts`/`.tsx`/`.mts` only).
      Commit: `chore(waitlist): document WAITLIST_SESSION_SECRET`

---

## Commit 4 — waitlist host routing

- [ ] 5. Create `lib/waitlist/host.ts` and wire the waitlist branch into
      `proxy.ts`, **in one commit** — the import must not land in a commit
      where its target does not exist.
      `host.ts` has **zero imports and must never gain one**: it is in
      `proxy.ts`'s bundle, and `proxy.md` warns against relying on shared
      modules (the warning is about shared *state*, which this file has none
      of — read this pass). It exports `WAITLIST_HOST` (from
      `process.env.NEXT_PUBLIC_WAITLIST_HOSTNAME` read as a literal member
      expression, defaulting to `waitlist.cantlefinance.xyz`, lowercased),
      `WAITLIST_SCHEME` (`http` when the host starts with `localhost`, else
      `https` — not decoration: a hardcoded `https://` would point all four
      marketing CTAs at `https://localhost:3000/join` in development),
      `MARKETING_URL = "https://cantlefinance.xyz"`, `WAITLIST_HOME = "/join"`,
      `WAITLIST_PATHS = ["/join"]`, `isWaitlistHost`, `isWaitlistPath`, and
      `waitlistUrl(path?)`. `isWaitlistHost` mirrors `isAppHost`'s port
      tolerance exactly. `/join` is free: `/`, `/waitlist`, `/blog`, and
      `/spike` are the occupied top-level paths (every `app/**/page.tsx`
      enumerated this pass; `app/page.tsx` is already gone).
      In `proxy.ts`: add `import { isWaitlistHost, WAITLIST_HOME } from
      "@/lib/waitlist/host"` (two symbols — importing `WAITLIST_PATHS` too
      would be an unused-import lint finding), amend the header comment's
      `No imports beyond next/server.` to name the one exception (**Req 2.3a
      sanctions this by name**; it is the only pre-existing line this spec
      changes in any shared file), and add the branch **after** the app-host
      branch: `if (isWaitlistHost(host)) { if (pathname !== "/") return
      NextResponse.next(); … rewrite to WAITLIST_HOME }`.
      **Do not touch the `matcher`.** Its `/ingest` and `/api` exclusions are
      absolute. Do not touch the app-host branch, the marketing-host
      redirect, `MARKETING_HOSTS`, `APP_PATHS`, or `APP_HOME`.
      `host.test.ts` covers: `WAITLIST_HOME ∈ WAITLIST_PATHS`;
      `isWaitlistHost` on the bare host, the host with a port, a different
      host, and `""`; `isWaitlistPath` accepting `/join` and `/join/status`
      and rejecting `/joined` and `/`; `waitlistUrl()` absolute and ending in
      `WAITLIST_HOME`; **both `WAITLIST_SCHEME` branches**, the localhost one
      by mutating `process.env.NEXT_PUBLIC_WAITLIST_HOSTNAME` and re-importing
      under a cache-busting specifier (`await import("./host.ts?localhost")`),
      which bun treats as a distinct module; no `WAITLIST_PATHS` entry
      colliding with `/waitlist`, `/blog`, `/spike`, or `/`; and
      `MARKETING_URL` being an absolute `https://` URL on
      `cantlefinance.xyz` with no path.
      Files: `seeker/lib/waitlist/host.ts`, `seeker/lib/waitlist/host.test.ts`,
      `seeker/proxy.ts`
      Verify: `bun test lib/waitlist/host.test.ts` — all cases pass, including
      both scheme branches. `bun run typecheck && bun run lint && bun run build`
      pass. `git diff proxy.ts` shows the matcher array byte-identical and the
      app-host and marketing-host branches byte-identical; the only changes
      are the import, the comment line, and the new branch. If the matcher
      diff is non-empty for any reason, **revert the hunk and stop**.
      Commit: `feat(waitlist): route waitlist.cantlefinance.xyz`

---

## Commit 5a — the pure contract module

- [ ] 6. Create `lib/waitlist/api.ts` and `lib/waitlist/api.test.ts` — the
      request/response contract every route and screen shares. No
      `server-only`, so both the client screens and `bun test` can load it.
      Exports: `sendCodeRequestSchema` (`email:
      z.string().trim().toLowerCase().pipe(z.email().max(MAX_EMAIL_LENGTH))`,
      `website: z.string().max(200).optional()` — the honeypot keeps the same
      field name `components/waitlist-form.tsx` already uses, so a bot that
      learned the old trap sees a familiar one); `verifyRequestSchema`
      (`code: z.string().trim().regex(/^\d{6}$/)`); the closed
      `VerifyReason = "ok" | "invalid" | "expired" | "locked" |
      "invalid_format" | "unavailable"`; `StatusResponse`;
      `LeaderboardRow { rank; member; points }`; `LeaderboardResponse`;
      `LEADERBOARD_LIMIT = 25`; and the `{ ok: boolean }` body shape.
      Import `MAX_EMAIL_LENGTH` from `lib/waitlist/schema.ts` and re-declare
      the email rule character for character — `schema.ts` stays read-only
      because `POST /api/waitlist` and `components/waitlist-form.tsx` both
      depend on it.
      `api.test.ts` carries the test that stops the duplication drifting
      (design-review NIT 1): a shared fixture corpus — valid, uppercase,
      whitespace-padded, 254-char, 255-char, missing `@`, missing TLD, empty —
      produces **identical accept/reject and identical normalized output**
      from `sendCodeRequestSchema` and `waitlistRequestSchema`. Plus:
      `verifyRequestSchema` accepts `"123456"` and `" 123456 "`, rejects
      `"12345"`, `"1234567"`, `"12 34 56"`, `"12345a"`, `""`, and `"١٢٣٤٥٦"`
      (non-ASCII digits); `website` is optional and rejected above 200 chars.
      Files: `seeker/lib/waitlist/api.ts`, `seeker/lib/waitlist/api.test.ts`
      Verify: `bun test lib/waitlist/api.test.ts` passes, including the parity
      corpus. `bun run typecheck && bun run lint` pass.

- [ ] 7. Create the crypto trio: `lib/waitlist/keys.ts`,
      `lib/waitlist/codes.ts`, `lib/waitlist/session.ts`, each with its test
      file. All pure, all free of `server-only`, all built on `node:crypto`
      (`randomInt`, `hkdfSync`, `createHmac`, `timingSafeEqual` — the design
      verified all four run under bun 1.3.11). No new dependency; no
      `Math.random()` anywhere.
      `keys.ts`: `KeyDomain = "code" | "session" | "ip"`, `SALT =
      "cantle-waitlist-v1"`, `deriveKey(secret, domain)` →
      `hkdfSync("sha256", secret, SALT, \`cantle:waitlist:${domain}:v1\`, 32)`.
      Three independent keys from one secret, so a code digest can never be
      replayed as a session signature.
      `codes.ts`: `CODE_LENGTH = 6`, `CODE_TTL_MS = 600_000`,
      `MAX_VERIFY_ATTEMPTS = 5`, `generateCode()` →
      `String(randomInt(0, 1_000_000)).padStart(6, "0")`, `digestCode`,
      `codesMatch` (length guard then `timingSafeEqual`, returning `false`
      rather than throwing on a mismatch), `isExpired(expiresAtMs, nowMs)`,
      `isBurned(attempts)`. `nowMs` is a parameter so tests drive the clock.
      `session.ts`: `SessionPayload { sub: number; exp: number }`,
      `SESSION_TTL_MS = 30 days`, `signSession`, and `verifySession(token,
      key, nowMs)` returning `SessionPayload | null` —
      `v1.<base64url(payload)>.<base64url(HMAC-SHA256(key, "v1." + payload))>`,
      rejecting a non-`v1` prefix, a part count other than three, undecodable
      base64, unparseable JSON, a payload failing the zod shape, a signature
      mismatch (constant-time), and `exp * 1000 <= nowMs`. It **never throws
      and never says why it failed.**
      Tests, per `design.md`'s test plan: `generateCode` is `/^\d{6}$/` across
      10,000 draws with first digits covering 0–9 (leading zeros reachable)
      and a loose uniformity bound; `digestCode` is 32 bytes, deterministic,
      and **different under a different key**; the plaintext does not appear
      in the digest hex; `codesMatch` true/false/false-not-throw;
      `isExpired` one ms before, exactly at, and one ms after; `isBurned` at
      0/4/5/6; `deriveKey` 32 bytes per domain, three distinct keys, stable
      per `(secret, domain)`, different per secret; session round-trip
      deep-equal, one rejection test per mutation (flipped payload byte,
      flipped signature byte, `v2.` prefix, two segments, non-base64, valid
      base64 that is not JSON, missing `sub`, string `sub`), expiry one
      second before / exactly at / after, cross-key rejection, and an extra
      `email` key in the payload **stripped by the parse** so a round trip can
      never return it. Codes in tests are generated at run time — **no
      committed fixture contains a code** (Req 19.4).
      Files: `seeker/lib/waitlist/keys.ts`, `seeker/lib/waitlist/keys.test.ts`,
      `seeker/lib/waitlist/codes.ts`, `seeker/lib/waitlist/codes.test.ts`,
      `seeker/lib/waitlist/session.ts`, `seeker/lib/waitlist/session.test.ts`
      Verify: `bun test lib/waitlist` passes. `bun run typecheck && bun run lint`
      pass.

- [ ] 8. Create the policy trio: `lib/waitlist/rate-limit.ts`,
      `lib/waitlist/points.ts`, `lib/waitlist/leaderboard.ts`, each with its
      test file. All pure, all free of `server-only`.
      `rate-limit.ts`: `MAX_CODES_PER_EMAIL = 3`,
      `EMAIL_WINDOW_MS: number | null = 24h` (typed nullable so flipping to a
      literal lifetime cap is a **one-constant change** — design-review
      NIT 3), `MAX_ATTEMPTS_PER_IP = 10`, `IP_WINDOW_MS = 1h`,
      `SHARED_IP_BUCKET = "unknown"`, `windowStart(nowMs, windowMs)` →
      `Date | null`, `isOverCap(count, cap)` → `count >= cap`, and
      `clientIpKey(headers)` with the precedence
      `x-vercel-forwarded-for` → `x-real-ip` → `x-forwarded-for`
      **rightmost** → `SHARED_IP_BUCKET`.
      `points.ts`: `POINT_KIND_EMAIL_VERIFIED = "email_verified"`,
      `POINTS_EMAIL_VERIFIED = 100`, `sumPoints(events)` → `0` for `[]`.
      **This is the single declaration of both constants**; `queries.server.ts`
      imports them and binds them as SQL parameters, so no SQL literal
      `'email_verified'` exists anywhere and a rename is a typecheck away
      from succeeding everywhere or failing loudly. The dependency runs one
      way only — `points.test.ts` must **never** import `queries.server.ts`,
      which carries `server-only` and would take `bun test` down at import.
      `leaderboard.ts`: `memberLabel(memberNo)` → `"Member 938"`, **not
      grouped** (an ordinal is an identifier, not a figure), and
      `toLeaderboardRow({ memberNo, points }, rank)` → `LeaderboardRow`. Its
      parameter type admits two numbers and nothing else, and the returned
      object is built key by key — **never by spreading a database row**.
      Tests: a comment in `rate-limit.test.ts` pinning the "counts are prior
      events" convention, then the email-axis boundary (0, 1, **2 → allowed
      (the third code)**, **3 → blocked (the fourth)**, 4 → blocked) and the
      IP-axis boundary (8 → allowed, **9 → allowed (the tenth)**, **10 →
      blocked (the eleventh)**, 11 → blocked); `windowStart` returning
      `now − windowMs` and **`null` for a `null` window**, with a case proving
      the lifetime mode counts every send regardless of age; window edges at
      exactly `windowStart` and one ms either side; `clientIpKey` precedence
      one case per header, whitespace trimmed, empty string treated as
      absent, and — **as its own named test** — given only
      `x-forwarded-for: "1.2.3.4, 9.9.9.9"` it returns `9.9.9.9`. A test
      asserting `1.2.3.4` would be asserting the bug.
      `points.test.ts`: `sumPoints([])` is `0` not null/NaN; adds correctly;
      the award constants asserted against `points.ts` alone.
      `leaderboard.test.ts`: `memberLabel(938)` → `"Member 938"`,
      `memberLabel(1204)` → `"Member 1204"` (ungrouped); `toLeaderboardRow`
      carries the passed-in rank; a **`fast-check@4.10.2` property** over
      arbitrary `memberNo`/`points` plus a deliberately contaminated input
      carrying `email: "a@b.co"` cast through `unknown` — for every generated
      row, `JSON.stringify(row)` never matches `/@/` and `Object.keys(row)`
      equals exactly `["rank", "member", "points"]`; and rank derivation over
      a fixture ordered points desc / verified asc / member_no asc producing
      `1..n` with no gaps, with a three-way points tie broken by
      `verified_at` then `member_no`.
      Files: `seeker/lib/waitlist/rate-limit.ts`,
      `seeker/lib/waitlist/rate-limit.test.ts`,
      `seeker/lib/waitlist/points.ts`, `seeker/lib/waitlist/points.test.ts`,
      `seeker/lib/waitlist/leaderboard.ts`,
      `seeker/lib/waitlist/leaderboard.test.ts`
      Verify: `bun test lib/waitlist` passes — the serializer property and
      both cap boundaries included. `bun run typecheck && bun run lint` pass.
      Commit 5a (steps 6–8, stage by name): `feat(waitlist): pure code, session, rate-limit and leaderboard logic`

---

## Commit 5b — the verification email

- [ ] 9. Create `lib/email/`: the template, the injectable orchestration, and
      the one module that may call Resend.
      `verification-code.ts` (pure): `(code) => { subject, html, text }`.
      Subject `Your Cantle verification code`; heading `Verify your email`;
      one instruction line; the 6-digit code at 32px with `letter-spacing:
      .25em` in a tinted panel; an expiry line naming **10 minutes** and
      saying the mail can be ignored if unrequested. A centred table with
      **inline styles only**. **Literal hex is sanctioned here and nowhere
      else** (Req 17.5) — exactly these five, each with a comment naming its
      token, in render order outermost first: `#F7F7F7` `--card` the OUTER
      canvas, `#FFFFFF` `--background` the INNER card surface, `#0A0A0A`
      `--foreground` ALL text, `#AA87FA` `--primary` the accent rule above the
      heading, `#EAE0FF` `--accent` the code panel and its 1px edge. **Invent
      no sixth hex**: `design.md` gives none for `border`/`input` or
      `muted-foreground`, so the panel edge is `#EAE0FF` and every line of
      text is `#0A0A0A` with hierarchy from size and weight. System font
      stacks only (`-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
      Helvetica, Arial, sans-serif` and `ui-monospace, SFMono-Regular, Menlo,
      Consolas, monospace`) — Geist would need a remote fetch. No remote font,
      stylesheet, or image; no tracking pixel; **the code appears in the body
      only**, never in the subject, a URL, or a link.
      `send.ts` (pure, no `server-only`): `SendFn`, the discriminated
      `SendResult = { ok: true } | { ok: false; kind: "not_configured" |
      "provider_error"; name?; message? }`, and
      `sendVerificationCode({ to, code, from }, send)`. It returns
      `not_configured` for an empty `from` or an empty code **without calling
      the stub**, and converts a thrown sender error into `provider_error`
      carrying `name` and `message` and **nothing else** — specifically not
      the recipient. It cannot no-op and cannot let a caller infer success
      from the absence of a throw.
      `resend.ts` (`import "server-only"` first line): `resendSender(apiKey)`
      → `SendFn`, throwing on an empty key so the module can never silently
      no-op, and normalizing Resend's `{ data, error }` return into a thrown
      `Error`. **This is the only `resend.emails.send` call site in the
      repository, it has no test file, and it is invoked only from
      `app/api/waitlist/send-code/route.ts`.** That is how hard stop 2 is
      enforced mechanically: a test that reached for it would die on
      `server-only`'s bare throw.
      `verification-code.test.ts`: the exact subject string, and that it does
      **not** contain the code; the HTML contains the code and the literal
      `10 minutes`; the text part contains **both**; neither part contains
      `http`, `src=`, `<img`, or `@font-face`; a `#[0-9a-fA-F]{3,6}` scan
      finds nothing outside the five pinned hexes; `000123` renders intact;
      and it **renders both parts to `${os.tmpdir()}/cantle-verification-code.{html,txt}`
      and logs the paths** for eyeball review (Req 1.4) — outside the
      repository, so nothing is committed and nothing needs cleaning up.
      `send.test.ts`: a stub `SendFn` receives exactly the expected `from`,
      `to`, `subject`, `html`, `text`, asserted key by key on the captured
      argument; a throwing stub yields `provider_error` with `name` and
      `message` and no recipient; an empty `from` or empty code yields
      `not_configured` **with the stub never called**.
      Files: `seeker/lib/email/verification-code.ts`,
      `seeker/lib/email/verification-code.test.ts`,
      `seeker/lib/email/send.ts`, `seeker/lib/email/send.test.ts`,
      `seeker/lib/email/resend.ts`
      Verify: `bun test lib/email` passes and prints the rendered-file paths.
      Open the logged HTML file and confirm the code is legible and the panel
      renders — record that in the handoff. `bun run typecheck && bun run lint`
      pass. **No mail is sent.**
      Commit: `feat(waitlist): verification-code email with an injectable sender`

---

## Commit 5c — server config, session cookie, and the query layer

- [ ] 10. Create `lib/waitlist/config.server.ts` and
      `lib/waitlist/session.server.ts`, and add the one additive export to
      `lib/waitlist/db.ts`.
      `config.server.ts` (`import "server-only"` first line): a local zod
      schema — `RESEND_API_KEY: z.string().min(1).optional()`,
      `WAITLIST_EMAIL_FROM: z.string().pipe(z.email()).default("no-reply@mailing.cantlefinance.xyz")`,
      `WAITLIST_SESSION_SECRET: z.string().min(44).optional()` — parsed with
      `parseEnv(schema, { … }, "server")`, reading each variable as a literal
      `process.env.X` member expression. A memoized `waitlistConfig()` returns
      `{ resendApiKey, emailFrom, keys }` where `keys` is
      `{ code, session, ip }` from `deriveKey`, or **`null` when the secret is
      unset**. Both secrets are `.optional()` **on purpose**: a *missing*
      variable is a fail-closed 503 the routes produce, not a module-load
      crash; a *malformed* one throws from `parseEnv`, which names the failing
      variable and never echoes its value. **Read it inside handlers, never at
      module scope**, so `bun run build` passes with nothing configured. Do
      not edit `lib/env/schema.ts`, `lib/env/client.ts`, or
      `lib/env/server.ts`.
      `session.server.ts` (`import "server-only"`): `SESSION_COOKIE =
      "cantle_wl_session"`; `SESSION_COOKIE_OPTIONS` = `{ httpOnly: true,
      secure: true, sameSite: "lax", path: "/", maxAge: SESSION_TTL_MS / 1000 }`
      with **no `domain` key** (Req 20.3) — `path: "/"` is forced, not
      chosen, because `/join/status` fetches the sibling path
      `/api/waitlist/status` and a `/join`-scoped cookie would never be sent;
      `secure: true` is unconditional because browsers treat
      `http://localhost` as a secure context, and a conditional would be
      exactly the development fallback the fail-closed NFR rules out. Plus
      `readSession()`: `await cookies()` from `next/headers` (**async in this
      version** — confirmed in the bundled `cookies.md`), then
      `verifySession`, returning `null` when absent, invalid, expired, or when
      the signing secret is unset.
      `db.ts`: add **exactly one** export, `waitlistSql()`, returning the
      cached `NeonQueryFunction` the private `client()` already builds. Do not
      touch `insertWaitlistEmail` and do not change `client()`'s
      throw-at-call-time contract.
      Files: `seeker/lib/waitlist/config.server.ts`,
      `seeker/lib/waitlist/session.server.ts`, `seeker/lib/waitlist/db.ts`
      Verify: `bun run typecheck && bun run lint && bun run build` pass — the
      build is the real check that nothing here is read at module scope.
      `bun test` still passes, which confirms no test file reaches a
      `server-only` module. `git diff lib/waitlist/db.ts` shows one added
      export and nothing else.

- [ ] 11. Create `lib/waitlist/queries.server.ts` — every new SQL statement,
      in one reviewable file. `import "server-only"` first line; **no test
      file**.
      Statements, exactly as `design.md` specifies them: the send-code upsert
      (`insert … on conflict (email) do update set email = excluded.email
      returning id` — `do nothing` returns zero rows for a duplicate and
      Req 10.3 forbids a second `select`, so the path stays structurally
      identical for a new address and a member; `created_at` and `verified_at`
      are untouched); `lockSignup` (`select id … for update`) and
      `reserveSend` (the guarded `insert … select … where (count) < $3
      returning id`) run as `sql.transaction([lockSignup, reserveSend])`;
      `releaseSend` (`delete from waitlist_code_sends where id = $1`);
      `countIpWindow` + `insertIpAttempt` as
      `sql.transaction([countIpWindow, insertIpAttempt])` — **count first**;
      `burnOutstanding` + `insertCode` as
      `sql.transaction([burnOutstanding, insertCode])`; the candidate lookup
      whose liveness predicate is **`consumed_at is null` only** (it must see
      burned rows or the `locked` branch is unreachable, Req 14.6); the
      one-statement attempt write `set attempts = attempts + 1, burned_at =
      case when attempts + 1 >= $2 then now() else burned_at end … returning
      attempts, (burned_at is not null) as burned`; the guarded consume
      (`where id = $1 and consumed_at is null and burned_at is null and
      expires_at > now() returning signup_id` — the authoritative expiry
      check, in Postgres); the verify-and-number statement using
      `case when s.member_no is null then nextval('waitlist_member_no_seq')
      else s.member_no end` (**`case`, not `coalesce`** — `coalesce` may
      evaluate a volatile function in a later argument and burn a sequence
      value) with `verified_at = coalesce(s.verified_at, now())` and
      `returning s.member_no, (b.verified_at is null) as first_verification`;
      the idempotent points insert `on conflict (signup_id, kind) do nothing`
      with **`kind` and `amount` bound as parameters imported from
      `points.ts`** — no SQL literal `'email_verified'` anywhere; the status
      query with the row-value position subquery `(s.verified_at, s.id) <=
      (me.verified_at, me.id)`; and the leaderboard query with
      `(count(*) over ())::int` (the parentheses are required — `::` cannot
      apply to an aggregate before its `over` clause) and
      `and s.member_no is not null`.
      **Driver rules that are not optional:** `@neondatabase/serverless`
      returns Postgres `bigint` and `numeric` as JavaScript **strings**, so
      cast every aggregate in SQL — `count(*)::int`,
      `coalesce(sum(p.amount), 0)::int` — and return the one epoch value as
      `(extract(epoch from c.expires_at) * 1000)::double precision as
      expires_at_ms`, because `float8` is parsed to a number while `numeric`
      and `int8` are not. Return `verified_at` **twice, both
      server-formatted** — `to_char(me.verified_at, 'YYYY-MM-DD') as
      verified_on` and `to_char(me.verified_at, 'DD Mon YYYY') as
      verified_label` — so no client-side `Date` exists anywhere in this spec.
      Use `sql.query(text, params)` with an explicit array for the **two
      rate-limit window predicates only**, which read
      `($2::timestamptz is null or created_at > $2)` and need one value in two
      positions (the tagged template allocates a fresh placeholder per
      interpolation; the `::timestamptz` cast is required because Postgres
      cannot infer a `null` parameter's type). The tagged template everywhere
      else, matching the house pattern in `db.ts`.
      **Execute nothing.** This file is verified by typecheck and by reading
      the SQL against `design.md`'s schema section (Req 28.5).
      Files: `seeker/lib/waitlist/queries.server.ts`
      Verify: `bun run typecheck && bun run lint && bun run build` pass.
      `bun test` still passes (no test imports this file). Read every
      statement against `design.md`'s "Database" section and record the
      line-by-line check in the handoff. **No query runs against
      `DATABASE_URL`.**

- [ ] 12. Create `scripts/migrate-waitlist-site.mts` — the additive schema
      extension. **Written, typechecked, read. NEVER EXECUTED.**
      Open with a top-of-file banner repeating hard stop 1 and stating the run
      order — **`migrate:waitlist` first, then `migrate:waitlist-site`** —
      because `alter table … add column if not exists` errors when the
      *table* is absent (`if not exists` guards the column, not the table), so
      a fresh database needs the base migration first. Then the same
      `parseEnv(serverSchema.pick({ DATABASE_URL: true }), process.env,
      "server")` guard `scripts/migrate-waitlist.mts` uses (read this pass),
      and a `console.log` of what it did.
      Statements, in order: two `alter table waitlist_signups add column if
      not exists` (`verified_at timestamptz` nullable with no default,
      `member_no bigint`); `create sequence if not exists
      waitlist_member_no_seq as bigint start with 1` (**not** `add column …
      generated always as identity`, which would backfill every existing row
      with a member number it must not have); `create unique index if not
      exists waitlist_signups_member_no_key`; the partial
      `waitlist_signups_verified_idx on (verified_at, id) where verified_at is
      not null`; `create table if not exists waitlist_codes` (`code_hash
      bytea`, `expires_at`, `attempts`, `consumed_at`, `burned_at`,
      `created_at`, FK `on delete cascade`) plus
      `waitlist_codes_unconsumed_idx on (signup_id, created_at desc) where
      consumed_at is null` — **the partial predicate is `consumed_at is null`
      only, with a comment saying it must be able to see burned rows**;
      `create table if not exists waitlist_point_events` plus
      `create unique index if not exists
      waitlist_point_events_signup_kind_key on (signup_id, kind)` (index
      inference does not need a named constraint, which is why no
      non-idempotent `alter table add constraint` appears); and the two
      append-only rate-limit tables `waitlist_code_sends` (keyed on
      `signup_id` by FK — **no second plaintext email**) and
      `waitlist_ip_attempts` (`ip_hash bytea` — **no raw IP**), each with its
      window index.
      **No `drop`, no `truncate`, no `delete`, no destructive `alter`, no
      `alter … type`, no `alter … set not null`, no data migration.** Every
      statement `if not exists`, so re-running is a no-op.
      Put the two **user-run** prune statements in the handoff, not in the
      script and not behind an endpoint (Req 18.8):
      `delete from waitlist_ip_attempts where created_at < now() - interval '7 days';`
      and `delete from waitlist_code_sends where created_at < now() - interval '30 days';`
      Files: `seeker/scripts/migrate-waitlist-site.mts`
      Verify: `bun run typecheck` passes (`.mts` is in `tsconfig.json`'s
      `include` — verified). `bun run lint` passes. Read every statement and
      confirm against this checklist, recording it in the handoff: every
      statement is `if not exists`; zero occurrences of `drop`, `truncate`,
      `delete`, `set not null`, or `alter … type`; `verified_at` is nullable
      with no default; `member_no` comes from a sequence, not an identity
      column. **Do not run `bun run migrate:waitlist-site`. Do not run
      `bun scripts/migrate-waitlist-site.mts`.** If any gate appears to
      require executing it, file a blocker.
      Commit 5c (steps 10–12, stage by name): `feat(waitlist): server config, session cookie, query layer and the additive migration`

---

## Commit 5d — the four API routes

All four follow `app/api/waitlist/route.ts`'s shape exactly (read this pass):
a module-level `const ROUTE = "api/waitlist/<name>"`, a private
`handler(req: Request)`, a `reply()` helper so no branch can invent a body
shape, and `export const POST = withServerMetrics(ROUTE, handler)` from
`@/lib/analytics/server`. The wrapper is **not optional on a GET** — it is
what emits `server_fn_invoked` and drains the RPC meter (Req 13.11). Both GET
routes also carry `export const dynamic = "force-dynamic"`; that export is
valid here because `cacheComponents` is **not** enabled in `next.config.ts`
(verified this pass — the bundled route-segment-config doc records that
`dynamic` is removed only when Cache Components is on), and `next.config.ts`
is on the forbidden-edit list so it stays off. Node runtime is the default.
`withServerMetrics` transitively pulls in `serverEnv`; that coupling is
**pre-existing and identical** to the route that already ships.

- [ ] 13. Create `app/api/waitlist/send-code/route.ts`.
      Order of operations, **structurally identical for a new address, an
      unverified signup, and a verified member** (Req 10.3 — no branch skips
      work, so there is no timing side channel): content-type check (400
      **without reading the body**), JSON parse, `sendCodeRequestSchema`;
      honeypot non-empty → **200 with nothing stored, nothing sent, and no
      event emitted** (the one deliberate analytics hole: bot traffic must not
      pollute the bucket that measures human typos); `waitlistConfig()` with
      either secret missing → 503 (stricter than Req 13.7 on purpose — storing
      a code digest needs the derived code key, and the alternatives are a
      plaintext code or an unkeyed hash); the signup upsert; the IP axis batch
      then `isOverCap(ipCount, MAX_ATTEMPTS_PER_IP)` → 429; the email axis
      batch, zero rows from `reserveSend` → 429, one row → keep
      `reservationId`; `generateCode()` + `digestCode` + the issue batch;
      `sendVerificationCode(…, resendSender(apiKey))`; on failure
      `releaseSend(reservationId)` then **502** (quota restored — Req 18.6
      satisfied in effect; if the compensating delete also fails, log
      `name` + `message` and move on, bounded at one row); else 200.
      Every row of `design.md`'s status table emits exactly one
      `waitlist_code_requested` with the stated `outcome`, so every member of
      that union has a call site — except the honeypot row, which emits
      nothing. The **429 body is byte-identical to the 400 and 500 bodies**;
      only the status differs. No response body, header, or log line carries
      an email address.
      Files: `seeker/app/api/waitlist/send-code/route.ts`
      Verify: `bun run typecheck && bun run lint && bun run build` pass.
      Hand-trace every row of `design.md`'s send-code table — status, body,
      event, logging, side effects — and record the trace in the handoff;
      there is no HTTP test harness and none is added. Confirm by reading that
      no branch interpolates `parsed.data.email` into a log, a response, or an
      event property.

- [ ] 14. Create `app/api/waitlist/verify/route.ts`.
      `{ email, code }` in the **JSON body only** — never a URL, a query
      string, or a GET. Response `{ ok, reason }` over the closed
      `VerifyReason`.
      Implement the **ordered precedence list** so exactly one branch fires,
      top to bottom: (1) zero rows from the candidate lookup → `invalid`;
      (2) `burned` → `locked`, **no write** (the row is terminal);
      (3) `isExpired(expires_at_ms, Date.now())` → `expired`, **no write**
      (spending an attempt on a dead code would let an attacker exhaust a
      legitimate holder's attempts); (4) digest mismatch → run the
      one-statement attempt write, then `locked` if its `returning burned` is
      true else `invalid`; (5) match → the success path. `burned` is checked
      **before** `expired` so a code that is both reports the terminal state.
      Success path, four statements: the guarded consume (zero rows → a
      concurrent request won → `invalid`); the verify-and-number statement;
      the idempotent points insert; then `signSession({ sub, exp },
      keys.session)` and `res.cookies.set(SESSION_COOKIE, token,
      SESSION_COOKIE_OPTIONS)` on a `NextResponse.json(body, { status: 200 })`.
      Comparison happens **in Node, not in SQL** — `bytea = bytea` is not
      constant-time and the plaintext is not in the database to compare
      against.
      **Every non-200 path emits `waitlist_verify_failed` carrying the same
      `reason` the body carries**, so the event stream and the response can
      never disagree; the 200 path emits `waitlist_code_verified` with the
      `first_verification` flag the verify-and-number statement already
      returned, so no extra query is needed. A missing signing secret → 503
      and **no cookie minted**. A database error → 500 with `invalid`, logged
      `name` + `message` only. No response body or log line carries an email
      or the code.
      Files: `seeker/app/api/waitlist/verify/route.ts`
      Verify: `bun run typecheck && bun run lint && bun run build` pass.
      Hand-trace every row of `design.md`'s verify table plus the five-step
      precedence list, and record it in the handoff. Confirm by reading that
      `locked` is reachable — i.e. the candidate lookup's predicate is
      `consumed_at is null` **only**.

- [ ] 15. Create `app/api/waitlist/status/route.ts` and
      `app/api/waitlist/leaderboard/route.ts`.
      **status** takes no input. Identity comes from `readSession()` and
      nothing else: the handler never touches
      `request.nextUrl.searchParams`, never reads a body, and never reads an
      identity header, so there is no number in any URL for an attacker to
      change. Every 401 — absent, malformed, expired, bad signature, unset
      secret, or a valid session whose subject is not a member — returns the
      **same generic body**. On success, one query returns
      `{ position, member_count, points, verified_on, verified_label }`.
      **`member_no` is not returned**: publishing the link between the
      pseudonym and the session is the one thing the `id`/`member_no` split
      exists to prevent. Database error → 500.
      **leaderboard** identifies nobody and takes **no parameters at all** —
      no limit, offset, page, cursor, or sort — and does not read the cookie.
      One query returns at most `LEADERBOARD_LIMIT` rows plus
      `member_count`, ordered points desc → `verified_at` asc → `member_no`
      asc. Rows are built only through `toLeaderboardRow`, so the response
      carries no email, no masked email, no hash, and **no timestamp at all**
      — `verified_at` orders the query and is never serialized. Database
      error → 500 with `name` + `message` logging, and the panel renders the
      honest empty state.
      Files: `seeker/app/api/waitlist/status/route.ts`,
      `seeker/app/api/waitlist/leaderboard/route.ts`
      Verify: `bun run typecheck && bun run lint && bun run build` pass.
      Hand-trace both status tables and record it. Confirm by reading that
      neither handler references `searchParams`, a request body, or any
      client-supplied identifier, and that the leaderboard response is
      assembled only from `toLeaderboardRow`.
      Commit 5d (steps 13–15, stage by name): `feat(waitlist): send-code, verify, status and leaderboard routes`

---

## Commit 5e — the `(waitlist)` route group

Everything in this commit renders on the **light** surface with **no `.dark`
wrapper and no `dark:` variant**, inherits Geist from the root layout, and
takes every colour from a semantic utility. `components/waitlist/wl-num.tsx`
is the group's **only** place `font-mono tabular-nums` is written, with two
named exceptions: the code `<input>` (the classes belong on the input) and
the leaderboard's Member `<td>` (so the column keeps its width).

- [ ] 16. Create the group shell and shared primitives.
      `app/(waitlist)/layout.tsx` (server): outermost element
      `min-h-svh bg-background text-foreground`, mirroring
      `app/(app)/layout.tsx` minus its `.dark` class (read this pass); a skip
      link as the first focusable element on every page, `sr-only` until
      focused, same pattern as the marketing layout; `<header>` with
      `CantleLogo` (imported **read-only** from
      `@/components/marketing/cantle-logo` — importing is not touching) plus a
      "Cantle" wordmark linking to `MARKETING_URL`; `<main id="main">`;
      `<footer>` with one line and a link to `MARKETING_URL`. **No `<nav>`** —
      there is nowhere to navigate, so Req 26.5's "every `<nav>` carries an
      `aria-label`" is satisfied vacuously rather than by adding an empty
      landmark. Group metadata with `metadataBase: new URL(\`${WAITLIST_SCHEME}://${WAITLIST_HOST}\`)`
      **derived from `host.ts`, never retyped**, a `title` default + template,
      a description, and `applicationName`. No `openGraph` key and no OG image
      file (see "Deliberate omissions").
      Then: `split-layout.tsx` (the `sm:grid-cols-2` shell with a decoration
      slot); `dot-grid.tsx` (inline SVG, **no image asset** — one `<pattern>`
      tiling a single `<circle>` at `fill-primary/40` on a ~16px pitch so the
      DOM holds one circle not hundreds, one large `<circle className="fill-accent">`
      behind it, `aria-hidden="true"` **and** `focusable="false"` on the
      `<svg>`, `hidden sm:block`; **deterministic geometry only — no
      `Math.random()` in render**, which would differ between server and
      client and break hydration; no `bg-[radial-gradient(...)]`, which is the
      exact bracket syntax Req 25.2 bans); `field.tsx` (label + input +
      `useId` + `aria-describedby`/`aria-invalid` wiring); `notice.tsx` (a
      `<p role="status" aria-live="polite">` that is **always in the DOM**);
      `wl-num.tsx`; and `stat.tsx`.
      Files: `seeker/app/(waitlist)/layout.tsx`,
      `seeker/components/waitlist/split-layout.tsx`,
      `seeker/components/waitlist/dot-grid.tsx`,
      `seeker/components/waitlist/field.tsx`,
      `seeker/components/waitlist/notice.tsx`,
      `seeker/components/waitlist/wl-num.tsx`,
      `seeker/components/waitlist/stat.tsx`
      Verify: `bun run typecheck && bun run lint && bun run build` pass — the
      build is what proves the new route group resolves with no path
      collision. Run the theme and `dark:` greps from step 20 scoped to the
      files added here; both must print nothing.

- [ ] 17. Create `/join` — screens 1 and 2 as **one route** with a
      discriminated step state.
      `app/(waitlist)/join/page.tsx` (server): the page's own `title` and
      `description`, `<SplitLayout right={<DotGrid/>}>`, and `<JoinScreens/>`.
      It reads **no `cookies()`, no `headers()`, no `searchParams`, and no
      `connection()`**, so it stays prerenderable; no `<Suspense>` boundary is
      needed anywhere in the group because nothing calls `useSearchParams()`.
      `join-screens.tsx` (`"use client"`): `type Step = { kind: "email" } |
      { kind: "code"; email: string }`. Two routes would put the email in a
      URL (forbidden) or lose it on reload (forcing a second send against a
      3-send cap). Reload is handled by `sessionStorage` under
      `seeker:waitlist:email` holding **the normalized address and nothing
      else** — not the code, not a digest, not an issue timestamp, because the
      server is the sole authority on expiry. Read it in an **effect, not
      during render**, so SSR and hydration agree. Clear it on successful
      verification (immediately before the redirect) and on "Use a different
      email"; the tab's own lifetime handles the rest.
      `email-step.tsx`: an "Early access" eyebrow chip
      (`bg-accent text-accent-foreground rounded-md px-2 py-1`), one `<h1>`
      **"Get early access to Cantle."**, a "Join the waitlist" sub-label, the
      supporting line *"We'll email you a 6-digit code to confirm the address
      is yours. Already joined? Use the same email and we'll send a fresh
      code."*, a labelled `type="email"` input with `autoComplete="email"`,
      `maxLength={254}`, and a client-side `sendCodeRequestSchema.safeParse`
      **before any network call**; the hidden honeypot as a `<div hidden>`
      wrapper with `tabIndex={-1}` and `autoComplete="off"`, copied in shape
      from `components/waitlist-form.tsx`; the primary CTA **"Send code"**
      reading **"Sending..."** (three periods, matching that file's
      `"Joining..."`) with `disabled` and `aria-busy` while in flight;
      `<AccessCodeNote/>`; and `<Notice/>`.
      Response handling — **200 and 429 are treated identically**, advancing
      to screen 2 with the same neutral line and no rate-limit message. That
      is what keeps the landing screen non-enumerating. 400 → stay,
      `aria-invalid`, "Enter a valid email address." in the live region.
      503/500/502/fetch rejection → stay, "Something went wrong. Try again in
      a minute.", and **never a claim that a code was sent**.
      `access-code-note.tsx` (`"use client"`): a
      `<button type="button">` styled as a text link (underlined,
      `rounded-sm`, `focus-visible:ring-3 focus-visible:ring-ring/50`) whose
      label is **`Have an access code? →`** verbatim, with the arrow as a
      **literal character in the text node** so it is part of the accessible
      name. `aria-expanded` toggles the disclosure *"Access codes aren't live
      yet. Join the waitlist and we'll send yours when they are."* A
      `<button>`, not an `<a>` — **Req 6.2 was amended for this**; there is no
      destination, and an `<a>` with no `href` is neither focusable nor
      exposed as a link, which would fail Req 26.3 while looking compliant.
      `code-step.tsx`: one `<h1>` **"Check your email."** (only one screen is
      in the DOM at a time, so the page always has exactly one `h1`); the
      neutral line *"If that address can receive a code, one is on its way.
      Codes expire in 10 minutes."*, which never says whether the address was
      already on the list; **a single `<input>`, not six boxes** — six-box OTP
      widgets are precisely what breaks paste and keyboard navigation — with a
      **visible** `<label>` ("6-digit code"), `inputMode="numeric"`,
      `autoComplete="one-time-code"`, `maxLength={6}`, `pattern="[0-9]*"`, and
      `font-mono tabular-nums` with wide tracking. Non-digits are stripped on
      change and **the strip is always narrated** ("Codes are 6 digits." in
      the live region) — stripping silently is what Req 7.2 rules out.
      Affordances: **Verify** (`disabled` + `aria-busy`, "Verifying...");
      **Send another code**, the **only** place a 429 surfaces as readable
      text, with **no remaining-sends count** (a count leaks prior activity on
      an address the visitor has not proven they own) — success announces *"A
      new code is on its way."*, 429 announces *"You've requested the maximum
      number of codes for this address. Try again tomorrow, or check your spam
      folder for the code we already sent."*; and **Use a different email**,
      which returns to screen 1, clears the step state and the
      `sessionStorage` key, and **does not invalidate the outstanding code**.
      Verify failures are driven by the closed `reason` enum, one message
      each, with `invalid` deliberately identical for a wrong code and for no
      outstanding code. On 200: clear the key, then
      `router.push("/join/status")` — the cookie is already set by the
      response. Every fetch sends `analyticsHeaders()` so the server events
      join the browser session.
      Files: `seeker/app/(waitlist)/join/page.tsx`,
      `seeker/components/waitlist/join-screens.tsx`,
      `seeker/components/waitlist/email-step.tsx`,
      `seeker/components/waitlist/code-step.tsx`,
      `seeker/components/waitlist/access-code-note.tsx`
      Verify: `bun run typecheck && bun run lint && bun run build` pass. Run
      the theme and `dark:` greps scoped to these files; both print nothing.
      Then read the rendered markup against the accessibility table and
      record, item by item in the handoff: the visible label, the
      always-present live region, the focus ring on every control, exactly one
      `h1` per step, the honeypot being out of the layout / accessibility tree
      / tab order, and `aria-busy` on both pending buttons.

- [ ] 18. Create `/join/status` — the cookie-gated status page, the stat row,
      and the leaderboard.
      `app/(waitlist)/join/status/page.tsx` (server shell): `await
      readSession()` and, when it is `null`, `redirect("/join")` from
      `next/navigation` — **in the render path, not inside a `try`/`catch` and
      not in an un-awaited promise**, both of which swallow the throw that
      makes `redirect` work. **No query flag on the redirect**: `/join` reads
      no `searchParams`, so a `?from=…` marker would be written by the gate
      and read by nobody; screen 1's standing copy is Req 8.1's neutral
      message. `export const dynamic = "force-dynamic"` and
      `robots: { index: false, follow: false }` in its metadata.
      The page **fetches nothing itself** — both panels call their route, so
      the two mandated endpoints have a caller and the shape, status codes,
      and non-enumerating bodies are defined and tested in one place. The
      cost, a pending state on first paint, is a skeleton with `aria-busy`.
      `<h1>`You're on the list.`</h1>`, then `status-panel.tsx`
      (`"use client"`, `GET /api/waitlist/status`): "Your position", the
      position as a large `<WlNum>`, "of N members" where N is the **member**
      count (never a signup count — a mixed pair would be incoherent), and a
      stat row of **Points**, **Verified**
      (`<time dateTime={verified_on}>{verified_label}</time>`, both
      server-formatted), and **Members**. **No referral stat. The member's
      email is rendered nowhere.** On a 401 it shows "Your session has
      ended." with a link back to `/join` — the page gate gives the clean
      redirect, the route's 401 is the second line of defence if the cookie
      expires between render and fetch.
      `leaderboard-panel.tsx` (`"use client"`,
      `GET /api/waitlist/leaderboard`): an `<h2>`, the heading
      `Showing <WlNum>1–25</WlNum> of <WlNum>1,204</WlNum> members` with both
      figures from the one response, and `<LeaderboardTable rows={…}/>`. It
      fires `waitlist_leaderboard_viewed { rows_shown }` **once after a
      successful load**, mirroring `components/marketing/blog-post-view.tsx`'s
      beacon pattern (read this pass). Empty state: *"No members yet. Verify
      your email to be the first on the board."* — **not a zero-filled fake
      row** — and the same state renders on a 500, so a database outage
      degrades to an honest sentence.
      `leaderboard-table.tsx` (presentational): a real `<table>` with
      `<caption className="sr-only">Waitlist leaderboard</caption>`,
      `<thead>`, `<tbody>`, and three `<th scope="col">` headers **Rank /
      Member / Points**. A grid of `<div>`s is not acceptable. Rows read
      `Member 938` from `memberLabel`, with `font-mono tabular-nums` on the
      whole Member `<td>`; the ordinal is **not grouped**, counts and points
      are. **No "you are here" marker** — it would link the published
      pseudonym to the session.
      **No `new Date()` in any render path.** Every date arrives
      pre-formatted from SQL.
      Files: `seeker/app/(waitlist)/join/status/page.tsx`,
      `seeker/components/waitlist/status-panel.tsx`,
      `seeker/components/waitlist/leaderboard-panel.tsx`,
      `seeker/components/waitlist/leaderboard-table.tsx`
      Verify: `bun run typecheck && bun run lint && bun run build` pass. Run
      both greps scoped to these files; both print nothing. Read the markup
      and record: one `h1`, `h2` on cards and nothing using `h3`, the real
      table with `scope="col"` and the `sr-only` caption, every numeral going
      through `<WlNum>` or carrying the classes with a stated reason, and
      `new Date()` appearing in no render path. `bun test` still passes.
      Commit 5e (steps 16–18, stage by name): `feat(waitlist): the (waitlist) route group — join, code entry and status`

---

## Commit 6 — remove the marketing waitlist dialog

- [ ] 19. Replace all **four** call sites and delete the dialog — **this must
      be one commit.** A commit that deletes the component while an importer
      remains breaks the build; one that fixes importers while the component
      still exists leaves it orphaned with no caller.
      Four call sites, all verified by grep this pass:

      | File | From | To |
      |---|---|---|
      | `components/marketing/site-header.tsx` | `<WaitlistDialog trigger="nav" />` | `<a>` with `buttonVariants()`, default size |
      | `components/marketing/hero.tsx` | `<WaitlistDialog trigger="hero" size="lg" />` | `<a>` with `buttonVariants({ size: "lg" })` |
      | `components/marketing/waitlist-band.tsx` | `<WaitlistDialog trigger="closing_band" />` | `<a>` with `buttonVariants()` |
      | `app/(marketing)/blog/[slug]/page.tsx` | `<WaitlistDialog trigger="blog_post" />` | `<a>` with `buttonVariants()` |

      All four are **real links**: `<a href={waitlistUrl()} rel="noreferrer"
      className={buttonVariants(...)}>Join the waitlist</a>`. Plain `<a>` with
      `rel="noreferrer"` is the documented convention for a cross-host link
      (`components/marketing/text-link.tsx` says so); `next/link` is for
      in-app navigation, and `@next/next/no-html-link-for-pages` does not fire
      on an absolute cross-origin URL. `buttonVariants` is already exported
      from `@/components/ui/button` (verified), so **no edit to
      `components/ui/**`** — and it already supplies the visible focus ring
      (`focus-visible:border-ring focus-visible:ring-3
      focus-visible:ring-ring/50`). The label stays "Join the waitlist" so
      nothing in the page's copy or rhythm shifts. `href` comes from
      `waitlistUrl()`, so **no component types a hostname** (Req 24.4).
      A shared helper component was considered and rejected: it would be a
      fifth new file in `components/marketing/**`, which Req 2.5 restricts to
      this one purpose, and four three-line `<a>` elements touch four files
      that must be touched anyway.
      Then delete `components/marketing/waitlist-dialog.tsx`. Its
      `waitlist_dialog_opened` call site goes with it; the `EventMap` entry,
      the `EVENT_AREA` mapping, and the `WaitlistTrigger` type **stay
      declared** — already commented as retired in step 3.
      **Touch nothing else in either tree.** `components/marketing/mobile-nav.tsx`
      keeps its now-false comment; correcting it would be the violation.
      `components/waitlist-form.tsx`, `app/api/waitlist/route.ts`, and
      `app/(app)/waitlist/page.tsx` are left working and unedited.
      Files: `seeker/components/marketing/site-header.tsx`,
      `seeker/components/marketing/hero.tsx`,
      `seeker/components/marketing/waitlist-band.tsx`,
      `seeker/app/(marketing)/blog/[slug]/page.tsx`,
      **deleted** `seeker/components/marketing/waitlist-dialog.tsx`
      Verify: **`bun run build` must pass before this is committed** — it is
      the only gate that catches a missed importer. Then
      `bun run typecheck && bun run lint && bun test` pass, and
      `grep -rn "WaitlistDialog" app components` returns only the
      `mobile-nav.tsx` comment. Load the landing page and a blog post in
      `bun run dev` and confirm all four CTAs keep their visual weight, that
      the navbar CTA is still a primary-looking button at every width, that
      the hero CTA is still the larger size, and that each is
      keyboard-focusable with a visible ring. Record it in the handoff.
      Commit (`git rm` the dialog, stage the four files by name):
      `feat(marketing): link the waitlist CTAs to the waitlist host`

---

## Final gate

- [ ] 20. Run the full gate, in this order, and write the handoff.
      **a. The scoped formatting write.** `bun run format` is never run (see
      "Gate commands"). Run exactly this, from `seeker/`:

      ```bash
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

      `proxy.ts` and `lib/analytics/events.ts` are in the list because this
      spec edits them, and that is safe because `bun run format:check` passed
      on the whole tree before this spec started (verified at design time) —
      so every pre-existing line is already canonical and a scoped `--write`
      can only normalize lines this spec added. **`app/api/waitlist/**/*.ts`
      will match the pre-existing `app/api/waitlist/route.ts`;** confirm with
      `git status` that it is unmodified afterwards, and if it is not, revert
      by re-editing and file a blocker. `.env.example` is not in the list
      because the glob is `.ts`/`.tsx`/`.mts` only.
      **b. `bun run format:check`** — read-only, exactly as CI runs it. Any
      failure outside the write list above goes in the handoff and is **left
      alone** (Req 28.8, 2.6).
      **c. The theme gate.** Both commands must print nothing. Run `grep` as
      **`/usr/bin/grep` by absolute path** — `grep` is aliased to ripgrep in
      this shell, and `rg` rejects `-E` alongside `--include`, which would
      make a failing gate read as a passing one. The `-d` precondition is not
      decoration: with `--include`, BSD grep given a nonexistent directory
      prints nothing and exits 1, indistinguishable from a clean result, so a
      misspelled path would make the gate pass vacuously.

      ```bash
      for d in 'app/(waitlist)' components/waitlist lib/waitlist; do
        [ -d "$d" ] || echo "GATE BROKEN: missing $d"
      done

      /usr/bin/grep -rnE "(#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?\b|[a-z](-|:)\[|\[&)" \
        --include='*.tsx' --include='*.ts' \
        'app/(waitlist)' components/waitlist lib/waitlist \
        | /usr/bin/grep -v 'href="#'

      /usr/bin/grep -rn 'dark:' --include='*.tsx' --include='*.ts' \
        'app/(waitlist)' components/waitlist lib/waitlist
      ```

      `lib/email/` is **excluded from the scope on purpose** — the template is
      the single sanctioned place for literal hex, so including it would
      guarantee a failing gate on a correct implementation.
      **d. `bun run typecheck`, `bun run lint`, `bun test`, `bun run build`** —
      all four pass.
      **e. The handoff**, at
      `.kiro/specs/cantle-waitlist-site/handoffs/<task-id>.md`, in
      `agent-workflow.md`'s format. It must carry: the files changed; the
      Done_Gate line with the test count; the pinned `resend` version and the
      full lockfile package delta; the **run order** `migrate:waitlist` then
      `migrate:waitlist-site`; the two **user-run** prune statements; the
      per-item accessibility record from steps 17 and 18; the SQL read-through
      record from steps 11 and 12; the rendered email file path; the deviation
      from `design.md`'s commit table (group 5 split into 5a–5e, with the
      reasoning above); and the five carried-forward notes — the IP axis is
      **best-effort** because `x-vercel-forwarded-for`'s trust comes from
      Vercel's platform docs and is not verifiable from this repository (the
      locked email axis is the real limit); `EMAIL_WINDOW_MS` is the rolling
      reading of "3 sends max" and a lifetime cap is a one-constant change;
      `components/marketing/mobile-nav.tsx` carries a now-false comment left
      deliberately for the marketing agent; an unknown path on the waitlist
      host renders the **marketing** 404 because `app/(marketing)/not-found.tsx`
      is the only one in the tree, accepted and cosmetic; and steering's
      `design.md` two-surface table still describes two hosts, a recorded gap
      in a user-owned file that is **not** edited.
      It must also state plainly **what could not be verified without the
      user** (Req 28.7): the migration against a real database; real mail
      delivery, its rendering in actual mail clients, SPF/DKIM alignment on
      `mailing.cantlefinance.xyz`, and spam placement; and live DNS for
      `waitlist.cantlefinance.xyz`.
      Files: `.kiro/specs/cantle-waitlist-site/handoffs/<task-id>.md`
      Verify: every command in a–d exits clean; the handoff exists and covers
      every bullet above.
      Commit: `docs(waitlist): handoff for cantle-waitlist-site` (the plan and
      task artifacts under `.kiro/specs/cantle-waitlist-site/` may be staged
      in this same commit, by name — never alongside source)

---

## Verification matrix

| Area | How it is verified | How it is **not** |
|---|---|---|
| Code generation, hashing, constant-time compare, expiry, burn, single-use | `bun test lib/waitlist/codes.test.ts` | — |
| HKDF domain separation | `bun test lib/waitlist/keys.test.ts` | — |
| Session sign/verify, tamper, expiry, cross-key, no-email-smuggling | `bun test lib/waitlist/session.test.ts` | — |
| Rate-limit arithmetic, both cap boundaries, the window `null` mode, IP spoof | `bun test lib/waitlist/rate-limit.test.ts` | — |
| Points idempotence constants and `sumPoints` | `bun test lib/waitlist/points.test.ts` | never by importing `queries.server.ts` |
| Rank derivation, tiebreak, and the serializer that cannot emit an email | `bun test lib/waitlist/leaderboard.test.ts` (`fast-check` property) | — |
| Email-rule parity with `schema.ts` | `bun test lib/waitlist/api.test.ts` | — |
| Host and path helpers, both scheme branches | `bun test lib/waitlist/host.test.ts` | — |
| Email template and sender | `bun test lib/email` with a stubbed `SendFn`, plus the rendered tmpdir file | **never by sending mail** |
| The SQL | read line by line against `design.md`, recorded in the handoff | **never by querying `DATABASE_URL`** |
| Route wiring, status codes, cookie headers, event emission | hand-traced against the per-route tables, recorded | no HTTP harness is added |
| Rendered markup and accessibility | read item by item against the accessibility table, recorded | no jsdom, no `@testing-library/*`, **no dependency added** |
| Route group resolves, no path collision, no dangling import | `bun run build` | — |
| Theme lock | the two `/usr/bin/grep` gates print nothing | — |
| Formatting | the scoped `--write` then `bun run format:check` | **never `bun run format`** |

## Deliberate omissions

Not built, each for a stated reason: `app/(waitlist)/opengraph-image.tsx` (no
requirement asks for it and the brand assets it would draw on belong to the
marketing spec — flagged as a cheap non-blocking follow-up); `robots.ts` and
`sitemap.ts` (not requested; the status page sets its own `robots: { index:
false }`); a group `not-found.tsx` and `error.tsx` (accepted consequence
recorded above); a "you are here" leaderboard marker; any admin surface, CSV
export, points-adjustment endpoint, or rate-limit reset endpoint; a widened
`FeatureArea`; and anything touching `blog_post_viewed`.

## Open items the implementer does not get to decide

Every design open question is answered and every assumption resolved
(`design.md` "Assumptions, resolved" and "Open questions, answered"): `/join`
is the path segment; `member_no` from its own sequence is the pseudonym
ordinal while `id` stays the never-published session subject; screens 1 and 2
are one route; reload is per-tab `sessionStorage` holding the address only;
`EMAIL_WINDOW_MS` is a rolling 24 hours. If the implementation hits a case
none of these covers, **file a blocker — do not improvise.** Steering outranks
this plan; where a spec needs a path `marketing-app-split.md` reserves without
a matching active exception, file a blocker rather than proceeding.





