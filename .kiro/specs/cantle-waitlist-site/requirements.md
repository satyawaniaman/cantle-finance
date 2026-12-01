# Requirements: Cantle waitlist site

> **Superseded (2026-10-29).** The waitlist host and the waitlist UI are
> retired at launch. The steering exception this spec relied on is replaced
> by `.kiro/steering/single-app.md`. `lib/waitlist/` points and leaderboard
> logic may be reused for Rewards. Kept for history only.

Spec id: `cantle-waitlist-site`. Branch: `marketing` (already checked out in
the main working tree — verified this pass: `git branch --show-current` →
`marketing`). No git worktree.

## Summary

A third host, `waitlist.cantlefinance.xyz`, serving a standalone three-screen
waitlist: email → emailed 6-digit verification code → a status page showing
the member's position, their points, and a pseudonymous leaderboard. It is
full-stack: hostname routing in `proxy.ts`, a new `app/(waitlist)` route
group, four API routes (send-code, verify, status, leaderboard), an additive
Postgres schema extension, a Resend transactional-email integration, and
security-sensitive one-time-code and session logic.

It **extends** the existing waitlist stack rather than replacing it.
`waitlist_signups` already exists with a unique `email`, and `POST
/api/waitlist` already inserts with `on conflict do nothing` for the app-host
page at `/waitlist`. Both keep working unchanged.

### Terminology (used precisely throughout)

| Term | Meaning |
|---|---|
| **Signup** | A row in `waitlist_signups`. Email captured; may be unverified. |
| **Member** | A signup whose email has been verified. Only members have a position, points, and a leaderboard row. |
| **Waitlist host** | `waitlist.cantlefinance.xyz`, or whatever `NEXT_PUBLIC_WAITLIST_HOSTNAME` overrides it to. |
| **Code** | A single-use 6-digit one-time verification code, hashed at rest. |

Every row that exists today survives the migration as an unverified signup.

### Authority

In order: the verbatim user messages, then this document, then the
always-included Steering_Docs (`product.md`, `design.md`,
`marketing-app-split.md`, `tech.md`, `analytics.md`, `agent-workflow.md`).
Per `marketing-app-split.md`'s precedence rule, **steering outranks this
spec** — the ownership grant in "Exception (active): the
`cantle-waitlist-site` spec" is the operative one, and nothing below widens
it. Where this document and that grant appear to disagree, the grant wins and
the gap is a blocker, not an improvisation.

### Assumptions (flagged for the design review)

- **A1 — Four dialog call sites, not three.** The task brief names three
  (`site-header.tsx` `trigger="nav"`, `hero.tsx` `trigger="hero"`,
  `waitlist-band.tsx` `trigger="closing_band"`). A fourth exists:
  `app/(marketing)/blog/[slug]/page.tsx` with `trigger="blog_post"`. All four
  must be replaced or `bun run build` breaks on a deleted import. Requirement
  24 lists four.
- **A2 — "3 codes per email" is read as a rolling window.** The user said
  "per email 3 send code max". Read literally as a lifetime cap it
  contradicts the mandated returning-user flow (a verified member who comes
  back a fourth time would be permanently locked out). Requirement 18 states
  it as 3 sends per email per rolling 24-hour window, held in one named
  server-side constant so flipping it to a lifetime cap is a one-constant
  change. The design review should confirm the reading.
- **A3 — The waitlist host renders on the LIGHT surface.** `design.md`'s
  two-surface table covers only the marketing host (light) and the app host
  (dark); it does not mention a third host. The root `ThemeProvider` is
  `forcedTheme="light"`, so an `app/(waitlist)` group with no `.dark` wrapper
  gets the `:root` light tokens with no theme code at all — which is what the
  task brief's "locked light-and-violet" requires. `design.md` is not edited
  to say so; the gap is noted here for the reviewer.
- **A4 — "of N members" counts members, not signups.** Position ranks
  verified members in verification order, so N is drawn from the same
  population. A mixed pair ("#3 of 50" where 47 cannot be ranked) would be
  incoherent.
- **A5 — New server env vars are parsed in a waitlist-owned module.** The
  ownership grant names `lib/env/server.ts` but **not** `lib/env/schema.ts`,
  where `serverSchema` actually lives. Requirement 22 therefore keeps both
  shared files untouched and parses the new vars with `parseEnv` plus a
  locally-declared schema inside owned code — the pattern
  `scripts/migrate-waitlist.mts` and `lib/analytics/server.ts` already use.
  This removes two files from the collision surface rather than requesting a
  grant extension.
- **A6 — `resend` resolves to 6.32.1.** Checked against the npm registry this
  pass (`registry.npmjs.org/resend/latest` → `resend-6.32.1.tgz`). The
  implementer re-verifies and pins whatever is current stable at install
  time.

### Amendments (design-review pass)

Three criteria were amended in response to the design review, recorded here
before any Task_Card is cut. A design cannot amend a requirement, so these
are changes to this document, not deviations declared in `design.md`.

| Criterion | Change | Finding |
|---|---|---|
| 4.2 | `proxy.ts` **consumes** `WAITLIST_PATHS` from `lib/waitlist/host.ts` rather than declaring it; `host.ts` is named as the single declaration of the routing surface. | M7 |
| 2.3a | New. Sanctions by name the one-line amendment of `proxy.ts`'s "No imports beyond next/server" header comment. | M7 |
| 6.2 | "secondary text link" → "secondary **text-styled control**", with the label kept verbatim including the arrow. | M13 |

Nothing else in this document changed. No criterion was weakened or removed.

---

## Functional Requirements

### Requirement 1: The two hard stops

**User story:** As the repo owner, I want the two irreversible actions
fenced off, so that an agent cannot write to the production database or mail
a stranger while building a waitlist.

#### Acceptance criteria

1.1 The spec SHALL NOT execute `bun run migrate:waitlist`, any
`scripts/migrate-waitlist*.mts` file, or any other statement that writes to
the database `DATABASE_URL` points at. `DATABASE_URL` may be production.

1.2 WHEN a migration script is authored THEN it SHALL be verified by
`bun run typecheck` and by reading the SQL only. Creating or altering tables
is the user's call, run by the user.

1.3 The spec SHALL NOT send real email to any address during development or
testing. No `resend.emails.send` call reaches the network from an agent's
machine.

1.4 WHEN the email module is verified THEN it SHALL be verified with the
Resend client stubbed (asserting on the arguments it would have been given)
and by rendering the HTML and plain-text parts to a local file for eyeball
review.

1.5 The spec SHALL NOT send verification mail to a third-party address under
any circumstance, including a "quick check". Only an address the account
owner controls is ever a valid recipient, and only when the user runs it.

1.6 WHEN either hard stop would need to be crossed to make a gate pass THEN
the executor SHALL file a blocker report and stop, never cross it.

---

### Requirement 2: Ownership boundaries

**User story:** As the planner coordinating two agents on one tree, I want
file ownership explicit, so that a parallel agent's commits never collide
with this spec's.

#### Acceptance criteria

2.1 The spec SHALL freely create, edit, delete, format, and stage only:
`app/(waitlist)/**`, `components/waitlist/**`, `app/api/waitlist/**`,
`lib/waitlist/**`, `lib/email/**`, `scripts/migrate-waitlist*.mts`, and
`.kiro/specs/cantle-waitlist-site/**`.

2.2 The spec SHALL make only narrowly-scoped **additive** edits to these
shared files, each in its own commit so a conflict is a one-hunk resolution:
`proxy.ts` (waitlist-host routing additions only), `package.json` /
`bun.lock` (the pinned `resend` dependency plus at most one waitlist
migration script entry), `.env.example` (new variable names with empty
values), and `lib/analytics/events.ts` (new `EventMap` keys plus their
`EVENT_AREA` mapping).

2.3 WHEN an edit to a shared file would restructure it — reorder, reflow,
rename, widen an existing union, or change an existing entry — THEN the
executor SHALL stop and file a blocker instead of editing.

2.3a **One named exception to 2.3**, sanctioned here so no executor has to
decide it: `proxy.ts`'s header comment currently ends `No imports beyond
next/server.` The waitlist-host branch makes that sentence false, so the
comment SHALL be amended to name the one added import. This is the only
change to a pre-existing line in any shared file that this spec permits.
Leaving a false invariant in the file is not an option, and a comment carries
no behaviour, so it is not a restructure. *(Added in the design-review pass,
finding M7.)*

2.4 The spec SHALL NOT touch, stage, revert, or reformat: `app/globals.css`,
`app/layout.tsx`, `app/providers.tsx`, `app/(app)/**`, `components/ui/**`,
`components/waitlist-form.tsx`, `components/theme-provider.tsx`,
`next.config.ts`, `components.json`, `tsconfig.json`, `lib/env/schema.ts`,
`lib/env/client.ts`, `lib/env/server.ts`, the root-level brand files
(`app/favicon.ico`, `app/icon.*`, `app/apple-icon.*`,
`app/opengraph-image.*`, `app/twitter-image.*`), or `public/brand/**`.

2.5 `app/(marketing)/**` and `components/marketing/**` SHALL be touched for
exactly one purpose: the waitlist-dialog removal in Requirement 24. No other
edit inside either tree is in scope, including a formatting pass.

2.6 WHEN `bun run typecheck`, `bun run lint`, or `bun run build` fails inside
a path listed in 2.4 THEN the executor SHALL report the failure in its
handoff and leave the file alone.

2.7 The spec SHALL NOT add, remove, or re-pin any dependency other than
`resend` (Requirement 23), and SHALL NOT run the shadcn CLI.

---

### Requirement 3: Explicitly excluded features

**User story:** As the product owner, I want the features I ruled out to stay
out, so that scope does not creep back in as a placeholder.

#### Acceptance criteria

3.1 The spec SHALL contain **no referral mechanic of any kind**: no referral
code input, no code generation, no invite link, no copy-invite button, no
"Friends joined" or "Invite reward" stat, no referral column on the
leaderboard, no referral column in the schema, and no referral property on an
analytics event.

3.2 The spec SHALL contain **no Telegram integration and no bot**: email is
the only channel. No Email/Telegram toggle, no handle field, no bot token.

3.3 The spec SHALL contain **no marketing waitlist dialog**. The waitlist
CTAs link to the waitlist host (Requirement 24).

3.4 "Have an access code?" SHALL be UI only (Requirement 9). It is the single
sanctioned placeholder in this spec.

3.5 The spec SHALL NOT add points for any action other than email
verification (Requirement 12). No sharing, streak, or daily-check-in award.

---

### Requirement 4: Waitlist host routing

**User story:** As a visitor typing `waitlist.cantlefinance.xyz`, I want the
waitlist landing screen, so that the waitlist has its own marketable address.

#### Acceptance criteria

4.1 `proxy.ts` SHALL gain a `WAITLIST_HOST` constant defaulting to
`waitlist.cantlefinance.xyz`, overridable by
`NEXT_PUBLIC_WAITLIST_HOSTNAME`, following the existing `APP_HOST` pattern
including its port-tolerant host match.

4.2 `proxy.ts` SHALL **consume** a `WAITLIST_PATHS` constant, declared in
`lib/waitlist/host.ts`, listing every top-level path the `(waitlist)` route
group serves. `lib/waitlist/host.ts` is the single declaration of the
waitlist routing surface — host, entry path, and paths — so no component or
route re-types any of them. *(Amended in the design-review pass, finding M7.
Declaring the constant in `proxy.ts` itself would leave it with no consumer
there: the waitlist host needs no path-based branch, 4.3 gives it a bare
`pathname !== "/"` test, and 4.5/4.8 forbid the marketing-host redirect that
`APP_PATHS` exists for. An unconsumed module-level `const` is an
`@typescript-eslint/no-unused-vars` finding, which would trade this
requirement for a failed gate.)*

4.3 WHEN a request arrives on the waitlist host for `/` THEN it SHALL rewrite
to the waitlist group's entry path, mirroring the app host's `/` → `/waitlist`
rewrite. Every other path on the waitlist host passes through.

4.4 Routing SHALL be decided by the `Host` header, never by a path prefix.

4.5 The existing app-host and marketing-host rules SHALL be unchanged: the
app host still rewrites `/` to `/waitlist` and passes everything else
through; the marketing host still 307-redirects `APP_PATHS` to the app host
and passes everything else through; every other host still passes through.

4.6 The `matcher` SHALL continue to exclude `/ingest` and `/api`. This is
absolute — a diff that drops either exclusion is rejected outright.

4.7 The `(waitlist)` group's top-level path segment SHALL collide with no
existing route. `/` (the `(marketing)` group), `/waitlist` (the `(app)`
group), `/blog`, and `/spike` are all taken; two pages resolving to one URL
is a hard build error in Next 16.

4.8 The waitlist group being reachable on the marketing and app hosts (both
pass unknown paths through) SHALL be an accepted, documented consequence,
not a reason to change either host's rules. The design states the decision
explicitly.

4.9 `NEXT_PUBLIC_WAITLIST_HOSTNAME` SHALL be read directly from
`process.env`, matching how `proxy.ts` already reads
`NEXT_PUBLIC_APP_HOSTNAME`, so `lib/env/schema.ts` and `lib/env/client.ts`
stay untouched.

---

### Requirement 5: Route group and shell

**User story:** As a visitor on the waitlist host, I want a page that looks
like Cantle, so that it reads as the same product as the landing page.

#### Acceptance criteria

5.1 A new `app/(waitlist)/` route group SHALL hold every waitlist page, with
its own `layout.tsx` supplying the group's metadata and chrome.

5.2 The group SHALL render on the light surface with **no `.dark` wrapper and
no `dark:` variant anywhere**. The root `ThemeProvider` already forces light.

5.3 The group SHALL NOT import `next/font`, edit `app/layout.tsx`, or
re-declare a font. Geist and Geist Mono arrive from the root layout.

5.4 Each page SHALL set a `Metadata` title and description written for the
waitlist host.

5.5 Any full-bleed container in the group SHALL repeat `bg-background`.

5.6 Shared waitlist UI SHALL live in `components/waitlist/`;
`components/waitlist-form.tsx` SHALL NOT be forked, edited, or imported by
this spec's screens — it still serves `app/(app)/waitlist/page.tsx` and is
read-only here.

---

### Requirement 6: Screen 1 — waitlist landing

**User story:** As a new visitor, I want to hand over my email and be told
what happens next, so that I know a code is coming and why.

#### Acceptance criteria

6.1 At and above the `sm` breakpoint (640px — Tailwind 4's default `40rem`,
with no `--breakpoint-*` override declared) the screen SHALL be a two-column
split. Below it, a single column with the left column's content first.

6.2 The left column SHALL contain, in order: a small "Early access" eyebrow
chip, one `<h1>`, a "Join the waitlist" sub-label, one line of supporting
copy, a labelled email input, a primary CTA reading "Send code", and below it
a secondary **text-styled control** reading "Have an access code? →" — the
label verbatim, arrow included. *(Amended in the design-review pass, finding
M13: "link" is relaxed to "text-styled control" so the placeholder can be a
`<button type="button">` disclosure. There is no destination — an access-code
backend is out of scope per 3.4 — and an `<a>` with no `href` is neither
focusable nor exposed as a link, which would fail 26.3 while looking
compliant. The control keeps the visual weight, the position, and the label of
a text link.)*

6.3 The supporting copy SHALL state both facts in newly-written Cantle copy:
a code is emailed to confirm it is them, and a returning visitor uses the
same email to get back in.

6.4 The right column SHALL be a decorative generative panel in
violet/lavender on white, built from CSS or inline SVG (a dot grid or
equivalent), with **no image asset**, and marked `aria-hidden`. Below `sm` it
may be hidden entirely.

6.5 The email input SHALL have a visible `<label>`, `type="email"`,
`autoComplete="email"`, `maxLength` of 254, and validate client-side against
the same normalization the server applies (trim, lowercase, RFC email, ≤254)
before any network call.

6.6 The form SHALL carry the same hidden honeypot field the existing signup
form uses, outside the layout, outside the accessibility tree, and off the
tab order.

6.7 WHEN the CTA is pressed THEN it SHALL disable, set `aria-busy`, and show
pending copy until the request settles.

6.8 WHEN send-code returns 200 **or** 429 THEN the UI SHALL advance to
Screen 2 showing the same neutral confirmation line, and SHALL NOT render a
rate-limit message on this screen. This is what keeps the landing screen
non-enumerating (Requirement 10).

6.9 WHEN send-code returns 400 THEN the input SHALL set `aria-invalid` and a
validation message SHALL be announced in an `aria-live` region; the screen
does not advance.

6.10 WHEN send-code returns 500 or 503, or the fetch rejects THEN a generic
retry message SHALL be announced and the screen SHALL NOT advance. It never
claims a code was sent.

6.11 The screen SHALL copy Umbra's **structure and flow only**. No colour,
gradient, typeface, illustration, or line of copy is taken from it.

---

### Requirement 7: Screen 2 — code entry

**User story:** As a visitor who just gave an email, I want to type the code
I was mailed, so that I can prove the address is mine.

#### Acceptance criteria

7.1 The screen SHALL present a code field with a **visible** `<label>`, and
accept exactly 6 digits. It SHALL be keyboard-friendly and paste-friendly: a
pasted 6-digit string lands correctly in one action.

7.2 The field SHALL use `inputMode="numeric"`, `autoComplete="one-time-code"`,
and reject non-digit characters without silently discarding what the user
typed.

7.3 A verify CTA SHALL disable and set `aria-busy` while the request is in
flight.

7.4 The screen SHALL show a neutral line stating that if the address can
receive a code, one was sent, and that codes expire in 10 minutes. It SHALL
NOT state whether the address was already on the list.

7.5 A resend affordance SHALL be present. WHEN pressed and the send succeeds
THEN a confirmation is announced. WHEN pressed and the response is 429 THEN
a readable message SHALL state that the maximum number of codes for this
address has been requested and what to do next. This is the only place a
rate-limit message appears.

7.6 The resend affordance SHALL NOT display a remaining-sends count, because
a count leaks prior activity on an address the visitor has not yet proven
they own.

7.7 A "change email" affordance SHALL return the visitor to Screen 1, clear
the in-progress code state, and SHALL NOT invalidate an outstanding code —
which stays valid until it expires, is used, or is burned.

7.8 Every error SHALL set `aria-invalid` on the field and be announced in an
`aria-live` region as readable text. A red border alone is not sufficient.

7.9 WHEN verify fails THEN the message SHALL be driven by the closed `reason`
set in Requirement 14 — wrong code and no-outstanding-code collapse into one
indistinguishable message, expired and locked each get their own.

7.10 The visitor's email SHALL NOT appear in the URL at any point. A reload
SHALL NOT strand the visitor and SHALL NOT force a second code send; the
design picks and justifies the mechanism (client state plus
`sessionStorage`, or a return to Screen 1 with the outstanding code still
valid) and states how the stored value is cleared.

---

### Requirement 8: Screen 3 — status page

**User story:** As a verified member, I want to see where I stand, so that
the waitlist feels like something I am actually in.

#### Acceptance criteria

8.1 The page SHALL be reachable only with a valid session cookie
(Requirement 20). WHEN the cookie is absent, expired, or fails signature
verification THEN the visitor SHALL be sent to Screen 1 with a neutral
message, never shown another member's data, and never shown an error that
reveals whether a member id exists.

8.2 The heading SHALL be an `<h1>` reading "You're on the list."

8.3 A card SHALL show the label "Your position", the position as a large
number, and "of N members", where N is the total member count (A4).

8.4 A stat row SHALL follow, drawn only from the member's own row and
aggregate counts — points, verified date, total members. It SHALL contain no
referral stat (Requirement 3.1).

8.5 Every number on the page — position, member count, points, rank — SHALL
carry `font-mono` and the `tabular-nums` utility.

8.6 The page SHALL NOT render the member's email address anywhere.

8.7 The page SHALL have exactly one `<h1>` and no skipped heading level.

---

### Requirement 9: Leaderboard

**User story:** As a member, I want to see the top of the leaderboard, so
that the points mean something, without any member's identity being exposed.

#### Acceptance criteria

9.1 The leaderboard SHALL be a real `<table>` with a `<caption>` or an
accessible name, `<thead>`, `<tbody>`, and `<th scope="col">` headers reading
Rank / Member / Points. A grid of `<div>`s is not acceptable.

9.2 The card heading SHALL state the shown range and the total, for example
"Showing 1–25 of 1,204 members", with both figures in `font-mono
tabular-nums`.

9.3 Members SHALL appear as pseudonyms in the form "Member 938", derived from
a stable per-member integer ordinal that never changes for that member.

9.4 The ordinal SHALL NOT be an email, a masked or partial email, a hash of
an email, or any other value derived from an email. The design names the
ordinal's source and shows it cannot be reversed to an address.

9.5 Rows SHALL be ordered by total points descending, then verified-at
ascending as a deterministic tiebreak, so the same data always produces the
same order.

9.6 The row count SHALL be capped by a server-side constant. The route SHALL
accept no client-supplied limit, offset, or page parameter.

9.7 The leaderboard SHALL include only members. Unverified signups never
appear.

9.8 WHEN the leaderboard is empty THEN an honest empty state SHALL render —
not a zero-filled fake row.

---

### Requirement 10: Returning member, and non-enumeration

**User story:** As someone already on the list, I want the same email to get
me back to my own status page, without the site telling a stranger that my
address is on it.

#### Acceptance criteria

10.1 WHEN an already-verified email is submitted on Screen 1 THEN a **fresh**
code SHALL be emailed and, on verification, the visitor SHALL land on their
own status page.

10.2 Screen 1 SHALL NOT reveal, by copy, status code, response body, or
redirect target, whether an address is already a signup or already verified.
This matches the discipline `POST /api/waitlist` already keeps (same 200 for
a new and a duplicate email).

10.3 The send-code path SHALL be structurally identical for a new address, an
unverified signup, and a verified member: upsert the signup row, issue a
code, send the mail. No branch skips work, so there is no timing side channel
to read.

10.4 Verification of an email that is already verified SHALL succeed, issue a
new session, and award no second points entry (Requirement 12.4).

---

### Requirement 11: Additive database schema extension

**User story:** As the database owner, I want the schema extended rather than
replaced, so that running the migration — whenever I choose to — cannot lose
a row.

#### Acceptance criteria

11.1 A **new** script matching `scripts/migrate-waitlist*.mts` SHALL carry
the extension. The existing `scripts/migrate-waitlist.mts` SHALL stay
functional and keep creating `waitlist_signups` as it does today.

11.2 Every statement SHALL be idempotent and re-runnable:
`create table if not exists`, `alter table ... add column if not exists`,
`create index if not exists`, `create unique index if not exists`.

11.3 The script SHALL contain **no** `drop`, no destructive `alter`, no
`truncate`, no `delete`, and no non-re-runnable data migration.

11.4 Existing `waitlist_signups` rows SHALL survive as unverified signups:
every added column is nullable or carries a default that is correct for a row
written before verification existed.

11.5 The schema SHALL cover verification state, points, and rate-limit state:
per-signup verification columns, a one-time-code store, a `point_events`
table, and durable rate-limit counters.

11.6 Points SHALL be stored as a `point_events` table with at minimum a
member reference, a `kind` column, an amount, and `created_at`, plus a
uniqueness constraint making each award idempotent per `kind` per member.
A single integer points column on `waitlist_signups` is explicitly rejected.

11.7 Position SHALL NOT be stored as a mutable integer. It is derived from
verification order at read time.

11.8 The code store SHALL hold only a hash of the code, never the plaintext
(Requirement 19).

11.9 The rate-limit tables SHALL NOT hold a second plaintext copy of an
email. The per-email counter keys on the signup row by foreign key.

11.10 The per-IP counter SHALL NOT store a raw client IP. It stores a keyed
hash or an equivalently non-reversible form, and the design states the
retention or pruning rule.

11.11 The migration script SHALL pass `bun run typecheck` (`.mts` is in
`tsconfig.json`'s `include`) and SHALL NOT be executed (Requirement 1).

11.12 `POST /api/waitlist` SHALL keep working against the extended schema,
unchanged in contract, for the app-host page that still calls it.

---

### Requirement 12: Points model

**User story:** As the product owner, I want points to start simple and stay
extensible, so that a second award type is an insert rather than a migration.

#### Acceptance criteria

12.1 A flat award SHALL be granted on successful email verification, with the
amount held in one named server-side constant.

12.2 Points SHALL accrue **only** to a verified member. No award on
send-code, no award on an unverified signup row, no award on a failed verify.

12.3 Each award SHALL be a `point_events` row with a `kind` identifying it
(the verification award uses one stable kind string).

12.4 WHEN a member verifies again THEN the uniqueness constraint SHALL make
the award idempotent: exactly one verification award exists per member
forever, and a repeat verification is not an error.

12.5 A member's total SHALL be the sum of their `point_events` amounts,
computed at read time. No denormalized total is stored.

12.6 WHEN a member has no `point_events` rows THEN their total SHALL read
zero, not null or blank.

---

### Requirement 13: `POST` send-code route

**User story:** As the client, I want one endpoint that issues a code, so
that the landing form and the resend affordance share one implementation.

#### Acceptance criteria

13.1 The route SHALL live under `app/api/waitlist/` and accept `POST` only.

13.2 WHEN `content-type` is not `application/json` THEN it SHALL return 400
without reading the body.

13.3 WHEN the body is not valid JSON, or fails the zod schema (email: trimmed,
lowercased, RFC email, ≤254 chars, required; honeypot: optional string ≤200)
THEN it SHALL return 400 with a generic body.

13.4 WHEN the honeypot field is non-empty THEN it SHALL return the success
shape, store nothing, and send nothing.

13.5 For a valid email the route SHALL, in one uniform path: upsert the
signup row, generate and store a hashed code, and hand the mail to Resend.

13.6 WHEN either rate limit is exhausted THEN it SHALL return 429 with a
generic body carrying **no** remaining count and **no** indication of list
membership.

13.7 WHEN `RESEND_API_KEY` is unset THEN it SHALL return 503 and SHALL NOT
claim a code was sent (Requirement 22.4).

13.8 WHEN the Resend call fails THEN it SHALL return 502 or 500, log only
`error.name` and `error.message`, and SHALL NOT consume the member's send
quota (Requirement 18.6).

13.9 WHEN the database call fails THEN it SHALL return 500 and log only
`error.name` and `error.message`.

13.10 No response body, header, or log line from this route SHALL contain an
email address.

13.11 The route SHALL be wrapped in `withServerMetrics` with a route string,
matching the existing `app/api/waitlist/route.ts` pattern.

---

### Requirement 14: `POST` verify route

**User story:** As a visitor holding a code, I want it checked and a session
issued, so that I reach my status page without passing my email around.

#### Acceptance criteria

14.1 The route SHALL accept `POST` only, with `{ email, code }` in the JSON
body. Neither value ever appears in a URL, a query string, or a `GET`.

14.2 Validation SHALL be: email as in 13.3; code exactly 6 ASCII digits after
whitespace is stripped, required. A failure returns 400 with `reason:
"invalid_format"`.

14.3 WHEN the code matches an unexpired, unused, unburned code for that
signup THEN the route SHALL mark it used, mark the signup verified (setting
`verified_at` on first verification only), insert the points award
idempotently, issue the session cookie, and return 200.

14.4 The response SHALL carry a `reason` drawn from a closed enum. Wrong code
and no-outstanding-code SHALL both map to a single `invalid` reason, so the
caller cannot tell whether a code is outstanding for an address. `expired`
and `locked` (attempts exhausted) are distinct.

14.5 Code comparison SHALL be constant-time over the stored hash
(Requirement 19.5).

14.6 WHEN a verify attempt fails THEN the attempt counter SHALL increment,
and WHEN the cap is reached THEN the code SHALL be burned and all later
attempts against it return `locked`.

14.7 A used code SHALL never verify a second time.

14.8 WHEN the session signing secret is unset THEN the route SHALL return 503
and issue no cookie — it fails closed rather than minting an unsigned
session.

14.9 No response body or log line SHALL contain an email address or the code.

---

### Requirement 15: `GET` status route

**User story:** As a verified member, I want my own position and points, so
that the status page has data, with no way to ask for anybody else's.

#### Acceptance criteria

15.1 The route SHALL identify the member **only** from the signed session
cookie. It SHALL accept no email, no member id, and no other identifying
parameter from the client, in any of the query string, body, or headers.

15.2 WHEN the cookie is absent, malformed, expired, or fails signature
verification THEN it SHALL return 401 with a generic body and no hint about
whether any member exists.

15.3 On success it SHALL return the member's derived position, their points
total, their verified date, and the total member count.

15.4 It SHALL NOT return the member's email, nor any other member's data.

15.5 WHEN the signing secret is unset THEN it SHALL return 401 or 503 and
treat every request as unauthenticated.

---

### Requirement 16: `GET` leaderboard route

**User story:** As a visitor, I want the leaderboard's rows, so that the
table renders without exposing who anyone is.

#### Acceptance criteria

16.1 The route SHALL return at most a server-constant number of rows, each
carrying rank, the pseudonymous ordinal, and a points total.

16.2 It SHALL accept no parameters — no limit, offset, page, cursor, or sort.

16.3 It SHALL return no email, no masked email, no email hash, and no
timestamp precise enough to single out a member.

16.4 It SHALL return the total member count alongside the rows, so the
heading's range and total come from one source.

16.5 Ordering SHALL match Requirement 9.5 exactly.

16.6 WHEN the database is unavailable THEN it SHALL return 500, log only
`error.name` and `error.message`, and the page SHALL render the honest empty
state rather than a broken table.

---

### Requirement 17: Verification email

**User story:** As someone who asked for a code, I want a short, legible
email that works in my mail client, so that I can read the code and act on
it.

#### Acceptance criteria

17.1 `lib/email/` SHALL hold the Resend client wrapper and the template. No
email-sending code lives in a route handler or a component.

17.2 The sender SHALL come from `WAITLIST_EMAIL_FROM`, defaulting to
`no-reply@mailing.cantlefinance.xyz` on the verified sending domain.
`onboarding@resend.dev` SHALL NOT be used for a real signup — it only
delivers to the account owner.

17.3 Every send SHALL include **both** an `html` part and a plain-text
alternative part.

17.4 The HTML SHALL contain: a heading, one line of instruction, the 6-digit
code rendered large with wide letter-spacing inside a tinted panel, and an
expiry line stating 10 minutes and to ignore the mail if it was not
requested.

17.5 The template SHALL use Cantle's locked palette. Literal hex is sanctioned
**only inside the email template**, because CSS custom properties do not
survive mail clients. The locked values SHALL be pinned there with a comment
naming the token each one stands for.

17.6 The template SHALL NOT fetch a remote font, a remote stylesheet, or a
remote image, and SHALL NOT embed a tracking pixel.

17.7 The code SHALL appear in the email body only — never in a subject line,
a URL, or a link.

17.8 The module SHALL be unit-testable with the Resend client stubbed: tests
assert on the `from`, `subject`, `html`, and `text` it would send, and that
the plain-text part contains the code and the expiry.

17.9 WHEN `RESEND_API_KEY` is unset THEN the module SHALL throw or return a
typed failure. It SHALL NOT no-op and SHALL NOT let a caller report success.

---

## Security Requirements

### Requirement 18: Rate limiting on two axes

**User story:** As the account owner paying the Resend bill, I want
send-code capped on two independent axes, so that nobody can bomb an inbox or
run up an uncapped bill.

#### Acceptance criteria

18.1 Both limits SHALL be enforced **server-side in the database or an
equivalently durable store**. In-memory-only and client-side enforcement are
both rejected: this deployment is serverless and process memory does not
survive.

18.2 **Email axis:** at most 3 sends per email address per rolling 24-hour
window (A2), held in one named server-side constant for both the count and
the window.

18.3 **IP axis:** a per-IP cap over a shorter window, held in named
constants, sized to stop an attacker cycling addresses from one source.

18.4 WHEN either cap is exhausted THEN send-code SHALL return 429 with a
generic, non-enumerating body (Requirement 13.6), and the UI SHALL surface it
only on the resend affordance (Requirement 7.5).

18.5 The client IP SHALL be derived from the trusted proxy header. WHEN no
usable IP can be derived THEN the request SHALL be counted against a single
shared bucket — the conservative direction, never unlimited.

18.6 The email-axis counter SHALL increment only on a **successful** hand-off
to Resend, so a provider outage does not burn a visitor's quota. The IP-axis
counter SHALL increment on every **attempt**, so retry-looping is still
capped.

18.7 Verify attempts SHALL be capped per code (Requirement 19.6), separately
from the send-code limits.

18.8 Resetting a counter SHALL be an operation the user runs, not an API
route. No endpoint clears a rate limit.

18.9 Rate-limit arithmetic — window boundaries, the off-by-one at exactly the
cap, and the attempt-versus-success split — SHALL be covered by `bun test`.

---

### Requirement 19: One-time code security

**User story:** As a member, I want the code protecting my entry to be
unguessable and short-lived, so that nobody can take over my place on the
list.

#### Acceptance criteria

19.1 Codes SHALL be exactly 6 decimal digits.

19.2 Codes SHALL be generated with a CSPRNG (`crypto.getRandomValues` or
`node:crypto.randomInt`). `Math.random()` is forbidden.

19.3 Digit generation SHALL be free of modulo bias, and all 10^6 values
SHALL be reachable — including codes with leading zeros, which are stored and
compared as the full 6-character string.

19.4 Codes SHALL be **hashed at rest**. The plaintext code SHALL exist only
in memory during the request that generates it and inside the email body. It
SHALL NOT be written to the database, a log line, an analytics event, a
response body, or a test fixture that is committed.

19.5 Comparison SHALL be constant-time over the stored digest
(`crypto.timingSafeEqual` or equivalent), with equal-length inputs, so a
timing signal cannot reveal a prefix.

19.6 Each code SHALL carry a capped number of verify attempts. On reaching
the cap the code is burned and can never verify, even with the right digits.

19.7 Codes SHALL expire 10 minutes after issue. Expiry SHALL be enforced
server-side against a server clock, never a client-supplied timestamp.

19.8 Codes SHALL be single-use: a successful verification marks the code used
and no second verification succeeds.

19.9 Issuing a new code for an address SHALL invalidate any earlier
outstanding code for that address, so at most one code is live per signup.

19.10 Code generation, hashing, constant-time comparison, expiry, burn, and
single-use SHALL be covered by `bun test`.

---

### Requirement 20: Non-enumerable status page and session identity

**User story:** As a member, I want my status page tied to a session only I
hold, so that changing a number in a URL cannot walk the list.

#### Acceptance criteria

20.1 Member identity SHALL be carried by a **signed** session cookie issued
on successful verification, and by nothing else.

20.2 The cookie SHALL be set `httpOnly`, `secure`, `sameSite: "lax"`, with an
explicit `path` and an explicit expiry.

20.3 The cookie SHALL NOT set a `domain` attribute, so it stays scoped to the
waitlist host and is not shared with the app or marketing hosts.

20.4 The signed payload SHALL carry the member reference and an expiry, and
SHALL be rejected when the signature does not verify, when it has expired, or
when the payload does not parse. Signature verification SHALL be
constant-time.

20.5 An email address SHALL NOT appear in the cookie, signed or otherwise.

20.6 No route or page SHALL accept a client-supplied member id, ordinal, or
email as an identity. Requirement 15.1 is the hard version of this.

20.7 A new signing-secret env var SHALL be introduced under the additive env
grant. It SHALL require a minimum length consistent with a 256-bit secret.

20.8 WHEN the signing secret is unset THEN every path that issues or trusts a
session SHALL **fail closed**: verify returns 503 and issues no cookie,
status treats the request as unauthenticated. No unsigned or
development-fallback session is ever minted.

20.9 Session signing and verification — round trip, tamper rejection,
expiry rejection, and the unset-secret path — SHALL be covered by `bun test`.

20.10 The JSON-only content-type check plus `sameSite: "lax"` SHALL be the
stated CSRF posture, and the design SHALL say so explicitly rather than
leaving it implied.

---

### Requirement 21: Email addresses never leave Postgres

**User story:** As a person who gave Cantle an email, I want it to exist in
exactly one place, so that it cannot leak through a log, an event, or a URL.

#### Acceptance criteria

21.1 An email address, or anything derived from one, SHALL NOT appear in a
PostHog event property — not as a value, not as a key, not hashed, not
masked.

21.2 An email address SHALL NOT appear in a log line. Error logging SHALL
emit `error.name` and `error.message` only, never the error object, the
request body, or the address.

21.3 An email address SHALL NOT appear in any error or success response body.

21.4 An email address SHALL NOT appear in a URL, a query string, a path
segment, a redirect target, or a fragment.

21.5 The leaderboard pseudonym SHALL NOT be derived from an email in any way
(Requirement 9.4).

21.6 The Resend API key, and any other secret, SHALL be referenced by
variable name only. A secret value SHALL NOT appear in a committed file, a
spec document, a test fixture, a log line, or a response. `.env.example`
carries names with empty values.

21.7 `sanitizeProps` SHALL NOT be bypassed: every capture goes through
`capture` / `captureServer`, never `posthog` directly.

---

### Requirement 22: Environment configuration, fail-closed

**User story:** As an operator, I want missing configuration to stop the
feature rather than silently degrade it, so that a misconfigured deploy never
pretends to have mailed somebody.

#### Acceptance criteria

22.1 The new server variables SHALL be `RESEND_API_KEY`,
`WAITLIST_EMAIL_FROM`, and a session signing secret.
`NEXT_PUBLIC_WAITLIST_HOSTNAME` is the one client-visible variable and is
already documented in `.env.example`.

22.2 These variables SHALL be parsed in a **waitlist-owned** server module
using `parseEnv` with a locally-declared zod schema, so `lib/env/schema.ts`
(outside the grant) and `lib/env/server.ts` stay untouched (A5). This follows
the pattern `scripts/migrate-waitlist.mts` and `lib/analytics/server.ts`
already use.

22.3 `.env.example` SHALL be updated additively with any new variable name,
an empty value, and a comment describing it. `RESEND_API_KEY` and
`WAITLIST_EMAIL_FROM` are already documented there; only the new entries are
added.

22.4 WHEN `RESEND_API_KEY` is unset THEN send-code SHALL fail closed with 503
and SHALL NOT report success (Requirement 13.7).

22.5 WHEN the signing secret is unset THEN session issue and session trust
SHALL fail closed (Requirement 20.8).

22.6 WHEN `DATABASE_URL` is unset THEN the module SHALL throw at call time,
not at module load, so the app still boots and `bun run build` still passes —
matching `lib/waitlist/db.ts`.

22.7 Env parse failure SHALL name the failing variable and SHALL NOT echo its
value.

22.8 The spec SHALL NOT read, print, or commit `.env.local`.

---

## Platform and Quality Requirements

### Requirement 23: The `resend` dependency

**User story:** As the planner, I want exactly one new dependency at a pinned
version, so that the lockfile diff is one line and reviewable.

#### Acceptance criteria

23.1 `resend` SHALL be the only dependency added.

23.2 Its version SHALL be resolved from the registry at install time and
pinned **exactly** — no `^`, no `~`, matching every pinned entry in
`tech.md`. A6 records 6.32.1 as the version current this pass; the
implementer re-verifies.

23.3 The pinned version SHALL be recorded in the handoff report.

23.4 WHEN any other package appears necessary THEN the executor SHALL stop
and write it up as a blocker rather than installing it.

23.5 The `package.json` / `bun.lock` edit SHALL be its own commit containing
nothing else.

---

### Requirement 24: Remove the marketing waitlist dialog

**User story:** As the product owner, I want the landing page's waitlist
buttons to send people to the waitlist site, so that there is one waitlist
experience instead of two.

#### Acceptance criteria

24.1 `components/marketing/waitlist-dialog.tsx` SHALL be deleted.

24.2 All **four** call sites SHALL be replaced with a link to the waitlist
host (A1): `components/marketing/site-header.tsx` (`trigger="nav"`),
`components/marketing/hero.tsx` (`trigger="hero"`),
`components/marketing/waitlist-band.tsx` (`trigger="closing_band"`), and
`app/(marketing)/blog/[slug]/page.tsx` (`trigger="blog_post"`).

24.3 Replacements SHALL keep the existing visual weight and label — the
navbar button stays a button-looking primary CTA at every width, the hero CTA
keeps its larger size — and SHALL be real links, keyboard-focusable with a
visible focus ring.

24.4 The link target SHALL be derived from the same configured waitlist
hostname `proxy.ts` uses, not a second hardcoded string in a component.

24.5 The dead `waitlist_dialog_opened` call site SHALL be removed with the
dialog. Its `EventMap` entry, its `EVENT_AREA` mapping, and the
`WaitlistTrigger` type SHALL **stay declared** and be commented as retired —
removing any of them breaches the additive-only grant.

24.6 `components/waitlist-form.tsx`, `POST /api/waitlist`, and
`app/(app)/waitlist/page.tsx` SHALL be left working and unedited.

24.7 `bun run build`, `bun run typecheck`, `bun run lint`, and
`bun run format:check` SHALL pass after the change, and the marketing spec's
hex/arbitrary-bracket grep gate SHALL still print nothing.

24.8 This is the **only** sanctioned edit inside `app/(marketing)/**` and
`components/marketing/**`. No other file in either tree is touched, including
by a formatting run.

---

### Requirement 25: Locked theme compliance

**User story:** As the design owner, I want the waitlist host to use the
locked tokens only, so that a third host does not become a third palette.

#### Acceptance criteria

25.1 Colour SHALL come from semantic Tailwind utilities only:
`bg-background`, `text-foreground`, `text-muted-foreground`, `bg-card`,
`bg-muted`, `bg-primary`, `text-primary-foreground`, `bg-accent`,
`text-accent-foreground`, `border-border`, `ring-ring`, `text-destructive`.
Token/opacity composites are acceptable.

25.2 No raw hex, no arbitrary bracket value (`bg-[...]`, `rounded-[Npx]`,
`text-[...]`, `[&_svg]:...`) SHALL appear in any `.ts` or `.tsx` file this
spec owns. The email template is the single exception (Requirement 17.5).

25.3 Text on violet SHALL be `text-primary-foreground` (near-black). White on
`#AA87FA` is ~2.8:1 and fails contrast.

25.4 `text-muted-foreground` SHALL be used as neutral grey secondary text,
never as a violet. Violet-on-lavender is `bg-accent text-accent-foreground`.

25.5 No `dark:` variant SHALL appear anywhere in the spec's files, and no
theme toggle SHALL be added.

25.6 Radius SHALL come from the scale: `rounded-lg` for buttons, inputs, and
cards; `rounded-md` for chips; `rounded-sm` for inline focus rings. Never
`rounded-[Npx]`.

25.7 Typography SHALL be Geist and Geist Mono only. No serif, no `next/font`
import, no change to `app/layout.tsx`.

25.8 Every on-screen number SHALL carry `font-mono` and the `tabular-nums`
utility (Requirement 8.5), using the `@utility` `globals.css` defines rather
than hand-written `font-variant-numeric`.

25.9 Spacing SHALL follow the 8px scale. The design names any half-step it
uses and why.

25.10 Compliance SHALL be checked by running the marketing spec's
hex/arbitrary-bracket grep, scoped to this spec's owned directories, and it
SHALL print nothing.

---

### Requirement 26: Accessibility, verified not assumed

**User story:** As a visitor using a keyboard and a screen reader, I want the
whole flow operable, so that I can join the waitlist like anyone else.

#### Acceptance criteria

26.1 Every input — including the 6-digit code field — SHALL have a visible
`<label>` associated by `htmlFor`/`id`. A placeholder is not a label.

26.2 Errors SHALL set `aria-invalid` on the offending control and be
announced in an `aria-live` region that is present in the DOM before the
error appears.

26.3 Keyboard focus SHALL be visible on every interactive element across all
three screens, including the secondary text link and the resend affordance.

26.4 Each screen SHALL have exactly one `<h1>` and SHALL NOT skip a heading
level.

26.5 Landmark elements SHALL be used (`header`, `main`, `nav`, `footer`), and
every `<nav>` SHALL carry an `aria-label`.

26.6 The leaderboard SHALL be a real `<table>` with `<th scope>` headers
(Requirement 9.1).

26.7 The decorative panel SHALL be `aria-hidden` and SHALL NOT be
keyboard-reachable.

26.8 State SHALL NOT be signalled by colour alone. Rate-limit, expiry, and
validation messages are readable text, not just a red border.

26.9 Buttons SHALL disable and carry `aria-busy` while a request is pending.

26.10 The code field SHALL support paste of a full 6-digit string and SHALL
be navigable with the keyboard alone.

26.11 Accessibility SHALL be verified by reading the rendered markup, not
asserted. The handoff lists what was checked and how. There is no DOM test
infrastructure installed (no jsdom, no `@testing-library/*`), so this is a
hand-verification with a written record — and no dependency is added to
change that.

---

### Requirement 27: Analytics, catalog-first

**User story:** As the product owner, I want the funnel measurable, so that I
can see where people drop out, with no email anywhere in the data.

#### Acceptance criteria

27.1 Every new event SHALL exist as an `EventMap` key in
`lib/analytics/events.ts` with a matching `EVENT_AREA` entry **before** any
call site uses it. Typecheck enforces this.

27.2 Event names SHALL be `snake_case`, shaped `object_action`. Properties
SHALL be `snake_case`.

27.3 The events SHALL cover: a code requested (with an outcome enum), a code
verified, a verification failure with a closed `reason` enum, and a
leaderboard view.

27.4 All new events SHALL map to the existing `"waitlist"` `FeatureArea`
member. `FeatureArea` SHALL NOT be widened — that union is the one line
guaranteed to conflict with the parallel agent.

27.5 No event property SHALL carry an email, a masked email, an email hash,
or a position or ordinal that identifies one member.

27.6 `events.ts` edits SHALL be purely additive: new keys and new
`EVENT_AREA` entries only. No existing entry is changed or removed
(Requirement 24.5).

27.7 Call sites SHALL NOT be guarded with a "if PostHog key set" check —
`capture` / `captureServer` already no-op without a key.

27.8 Server-side events SHALL go through `captureServer` with the request, so
`commonProps` and `sanitizeProps` both run.

---

### Requirement 28: Gates and verification method

**User story:** As the planner, I want to know exactly what was verified and
what could not be, so that the handoff is reviewable without re-running
everything.

#### Acceptance criteria

28.1 `bun run typecheck` and `bun run lint` SHALL pass, run from `seeker/`.

28.2 `bun test` SHALL pass and SHALL cover: code generation and hashing,
constant-time comparison, expiry, burn and single-use, rate-limit arithmetic
on both axes, points idempotence, position and leaderboard rank derivation
including the tiebreak, session sign/verify with tamper and expiry rejection
and the unset-secret fail-closed path, and the email template's HTML and text
parts with the Resend client stubbed.

28.3 `bun run format` SHALL be run before handoff, and `bun run format:check`
SHALL pass.

28.4 `bun run build` SHALL pass — required because Requirement 24 deletes a
component with four importers and Requirement 5 adds a route group.

28.5 Database behaviour SHALL be verified by reading the SQL and by unit tests
over pure logic. Nothing is verified by running a query against
`DATABASE_URL` (Requirement 1).

28.6 Email behaviour SHALL be verified with a stubbed client plus a rendered
HTML file. Nothing is verified by sending mail (Requirement 1).

28.7 The handoff SHALL state plainly what could **not** be verified without
the user's involvement: the migration against a real database, real mail
delivery and its rendering in actual mail clients, and live DNS for the
waitlist host.

28.8 WHEN a gate failure originates outside this spec's owned files THEN it
SHALL be listed in the handoff rather than fixed.

28.9 Handoff and blocker reports SHALL be written to
`.kiro/specs/cantle-waitlist-site/handoffs/<task-id>.md`, one file per task.

---

## Non-Functional Requirements

- **Durability over convenience.** Rate limits and code state live in
  Postgres. The deployment is serverless; process memory does not survive
  between invocations, so an in-memory limiter is not a limiter.
- **Fail closed.** Every missing secret stops the affected path with an
  explicit status rather than degrading to a weaker mode. There is no
  development fallback for the signing secret and no "pretend it sent" for
  the mail path.
- **Prerendering.** The status page reads a cookie, which opts it into
  dynamic rendering by design. Screens 1 and 2 SHALL NOT read `cookies()`,
  `headers()`, `searchParams`, or `connection()`, so they stay
  prerenderable. No `new Date()` in render anywhere — a build-time date
  freezes.
- **One query per view.** The status and leaderboard routes each resolve
  their data in a bounded number of queries; position and point totals are
  derived in SQL, not by fetching rows and summing in JS.
- **Idempotence.** The migration is re-runnable, the points award is
  constrained unique, and the signup insert stays `on conflict do nothing`.
- **Shared-file hygiene.** Each shared-file edit is its own commit. The
  parallel agent is committing to `foundation`; a one-hunk conflict is the
  design target.
- **Copy.** All copy is newly written for Cantle. Umbra supplies structure
  and flow only — never a colour, a typeface, an illustration, or a sentence.

## Out of Scope

- Any referral mechanic: codes, links, invite rewards, friend counts,
  leaderboard referral columns (Requirement 3.1).
- Telegram, any bot, and any non-email channel (Requirement 3.2).
- A marketing waitlist dialog or any inline waitlist form on the marketing
  host (Requirement 3.3).
- An access-code redemption backend. The link and its destination state are
  UI only (Requirement 9 / 3.4).
- Executing the migration, creating tables, or writing production rows.
- Sending real mail, verifying deliverability, or testing mail-client
  rendering.
- Changing app-host or marketing-host routing behaviour, or the `proxy.ts`
  matcher exclusions.
- Editing `app/globals.css`, `app/layout.tsx`, `app/providers.tsx`,
  `components/ui/**`, `components/waitlist-form.tsx`, `lib/env/schema.ts`,
  `lib/env/server.ts`, `next.config.ts`, or `components.json`.
- Widening the `FeatureArea` union, or changing `blog_post_viewed` — both
  belong to other agents. The user's question about what `blog_post_viewed`
  does is answered in conversation, not by a code change here.
- Any dependency other than `resend`, including DOM test tooling.
- An admin surface, a CSV export, a points-adjustment endpoint, or a
  rate-limit reset endpoint.
- Mobile app, dark surface for the waitlist host, and any theme toggle.

## Open Questions for the Design

1. **The window reading in A2** — 3 sends per email per rolling 24 hours, or
   a literal lifetime cap of 3? The requirement states the window; the design
   confirms or escalates.
2. **The waitlist group's top-level path segment** (Requirement 4.7) — must
   avoid `/`, `/blog`, `/waitlist`, and `/spike`. The design names it.
3. **The pseudonym ordinal's source** (Requirement 9.3/9.4) — verification
   ordinal, or a separate non-sequential stable integer? The design picks and
   shows it is not reversible to an address.
4. **Screen 2 reload behaviour** (Requirement 7.10) — client state plus
   `sessionStorage`, or a return to Screen 1 with the outstanding code still
   valid? The design picks and states how any stored value is cleared.
5. **Screens 1 and 2 as one route or two** — either satisfies the
   requirements; the design chooses and justifies it against 7.10.
