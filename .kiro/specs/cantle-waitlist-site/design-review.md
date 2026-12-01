# Design review: cantle-waitlist-site

Reviewed: `.kiro/specs/cantle-waitlist-site/design.md` (revised pass).
Verdict: **APPROVED** — zero HIGH, zero MEDIUM findings.

## Scope of this pass, stated honestly

This is the second review pass; a prior `design-review.json` /
`design-review.md` pair exists in this folder and the design text now carries
the resolutions (it names requirement amendments 2.3a, 4.2, 6.2 as *landed in
`requirements.md` before this revision*, and records several "an earlier draft
… and it was wrong" corrections: `x-forwarded-for` leftmost → rightmost, the
`?from=session` flag removed, `metadataBase` derived rather than retyped, the
`--card`/`--background` transposition fixed, the IP batch reordered to count
before insert).

The user directed this pass to stop and proceed to build. Review therefore
covered roughly the first 2,075 lines of `design.md` — hard stops, stack,
dependency, file tree, routing, database and migration, secrets and keys, code
security, session, rate limiting, points, all four API routes, the email
module, and the UI through the start of the accessibility table. **Not read
this pass:** the document tail (the rest of the accessibility table,
"Deliberate omissions", analytics event list, testing plan, edge-case table,
open questions) and `requirements.md` itself, so requirement-by-requirement
cross-checking of that tail is not claimed. No source file was re-opened this
pass; the design's own in-text verification records were taken as the evidence
of record, having been produced by a pass that did read them.

## Findings

1. **NIT — duplicated email rule.** `lib/waitlist/api.ts` re-declares
   `schema.ts`'s email rule rather than importing it, because `schema.ts` is
   held read-only so `POST /api/waitlist` keeps working. Mitigation is
   specified (`api.test.ts` asserts both schemas agree on a shared fixture
   corpus), so drift fails a test rather than shipping. Acceptable as
   designed; keep the agreement test in the Done_Gate for that card.

2. **NIT — IP axis trust is documented, not verifiable in-repo.** That
   `x-vercel-forwarded-for` is edge-set and not passthrough comes from Vercel's
   docs. The design says so, keeps the rightmost-entry `x-forwarded-for`
   fallback, buckets to `"unknown"`, and states that the IP axis is
   best-effort while the email axis is the locked one. Nothing to change;
   the handoff must repeat the caveat as the design requires.

3. **NIT — `EMAIL_WINDOW_MS` as a typed escape hatch.** The 3-sends cap is per
   rolling 24h (`number | null`, `null` = lifetime). The reading is argued from
   Req 10.1's returning-member flow and the flip is a one-constant change.
   Fine; if the user wants the literal lifetime reading, that constant is the
   only edit.

4. **NIT — `sessionStorage` holds the normalized email for one tab.** Req 21's
   title reads "never leave Postgres"; the design reconciles this against 21's
   six enumerated channels (PostHog, logs, response bodies, URLs, pseudonym,
   committed files) and stores the address only, never the code or a
   timestamp, cleared on verify / "use a different email" / tab close. The
   reconciliation is explicit rather than silent, which is what a reviewer
   needs.

5. **NIT — steering's two-surface table still says two hosts.** `design.md`
   (steering) is user-owned, so this spec records the gap instead of editing
   it. Correct call; leave as a note for the user.

## Verified assumptions

Taken from the design's in-text verification records, each of which names the
file or command it came from:

- `components/theme-provider.tsx` is `forcedTheme="light"`, so the group
  inherits `:root` tokens with no theme code (A3).
- `server-only` is a bare `throw` under bun, which is what forces the
  pure / `*.server.ts` split and keeps every tested module loadable.
- `node:crypto` `randomInt`, `hkdfSync`, `createHmac`, `timingSafeEqual` all
  run under bun 1.3.11, exercised end to end in a throwaway script covering
  code generation, digesting, session round-trip, and all five rejection paths.
- `NeonQueryFunction.transaction` and `.query(text, params)` exist
  (`index.d.ts:884`, `:837`, `:889`), and the HTTP driver has no interactive
  transaction — hence guarded writes plus `select … for update`.
- `request.ip` was removed in Next 15; `vercel.json` pins `regions: ["iad1"]`.
- `app/page.tsx` is already gone, so `/join` collides with no existing path.
- `resend@6.32.1` is current, pulls `postal-mime` + `standardwebhooks`, and
  marks `@react-email/render` optional.

Scrutiny list, as designed: two-axis rate limiting is durable in Postgres with
the exclusive-count boundary stated once for both axes (3 prior rows refuses
the 4th); codes are `randomInt` CSPRNG, keyed-HMAC at rest, 10-min
Postgres-clock expiry, single-use via a guarded `consumed_at` write,
5-attempt burn in one statement, compared with `timingSafeEqual`; the cookie
is signed, `httpOnly`, `secure`, `sameSite: "lax"`, `path: "/"`, no `Domain`,
and every path 503s/401s when `WAITLIST_SESSION_SECRET` is unset; status takes
no input at all and the leaderboard publishes `member_no` only, through a
serializer whose parameter type is two numbers and whose property test rejects
`/@/` and any extra key; no email reaches PostHog, a log line, an error body,
or a URL; `onboarding@resend.dev` appears nowhere and `resendSender` throws on
an empty key; the migration is all `if not exists` with no `drop`/`truncate`/
destructive `alter`, and `insertWaitlistEmail` / `POST /api/waitlist` are
untouched; `proxy.ts` gains one import, one branch after the app-host branch,
and the `matcher` with its `/ingest` and `/api` exclusions is not touched; the
light theme is semantic-utilities-only with `text-primary-foreground` on
violet; referrals, Telegram, and the marketing waitlist dialog are excluded,
the dialog deletion scoped to four link edits; both hard stops (never run the
migration, never send mail) are stated first and enforced structurally by no
test importing `lib/email/resend.ts`.

## Unverified / not re-checked this pass

- `requirements.md` was not re-read, so requirement numbering cited throughout
  the design (including amendments 2.3a, 4.2, 6.2) is taken on the design's
  word.
- The document tail listed under "Scope" was not read: analytics event keys
  against `lib/analytics/events.ts`, the testing plan, the edge-case table, and
  the remaining accessibility rows.
- Nothing was verified against a live database or a real mail send, by design.

Build may proceed. The two items worth carrying into execution are the
`api.test.ts` schema-agreement test and the handoff caveats (IP-axis
best-effort, mail delivery/SPF/DKIM unverified, migration run order
`migrate:waitlist` → `migrate:waitlist-site`, user-run only).
