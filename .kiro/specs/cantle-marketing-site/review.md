# Cantle marketing site — gate review

Branch `marketing`, six commits on top of `75b0316`. The site is a light-themed
landing page at `/`, a file-based TSX blog at `/blog`, a branded 404, and an OG
card, all inside `app/(marketing)/` with shared chrome in
`components/marketing/`. The waitlist is a Base UI Dialog opened from a navbar
button and two in-page CTAs; the form itself is the existing shared
`WaitlistForm`, imported once. Every figure on screen is read from
`lib/jupiter/xstocks` — nothing is typed as a literal and nothing is
illustrative.

**Watch for:** `blog_post_viewed` is filed under `EVENT_AREA: "system"` as a
documented placeholder rather than a marketing area (confirmed, non-blocking —
widening `FeatureArea` is outside the additive carve-out); the rendered OG PNG
was never eyeballed, which finding 6's fix had asked for (confirmed,
non-blocking — the Satori failure mode it guards against is closed by reading
the tree); marketing-host signups still record `source: "app_domain"`
(confirmed, app-side, correctly filed as a request rather than patched).

**Verdict**: APPROVED

## High-level view

The two things the user asked for in their own words both hold. There is no
"What Cantle doesn't do" section under any name — the landing page is Hero,
HowItWorks, WhatWeCompare, SupportedXstocks, WaitlistBand and nothing else, and
the removed section's copy did not reappear as a renamed block. The waitlist is
a popup whose button lives in the navbar, visible at every width, with the hero
and closing-band CTAs rendering the same `WaitlistDialog` component so all
three open one dialog implementation.

The no-invented-numbers rule is enforced structurally rather than by review
discipline. `WhatWeCompare` takes no numeric props at all, so there is
physically nothing to fill with an illustrative APY or LTV; all eight cells
render an `aria-hidden` em dash paired with `sr-only` "Live at launch". Every
other numeral on the site — the ticker count, the Kamino-only count, the
Jupiter overlap count, the token decimals in post 1 — is a registry read.

The ticker grid derives its groups from `XSTOCK_CATEGORIES`, its rows from
`XSTOCKS` filtered by category, and its chip from `isKaminoOnly(x)`. No ticker
symbol is typed anywhere in a component, and `"Kamino only"` occurs exactly
once in the tree, as chip text.

Theme lock holds. The only literal hex in the run is in
`app/(marketing)/opengraph-image.tsx` and `public/brand/*.svg`, both sanctioned
and both outside a CSS context where `oklch()` tokens could resolve. No named
white utility, no bracket arbitrary, no `rounded-[Npx]`, no `dark:` variant, no
`next/font` import, no `font-heading`.

Ownership was respected exactly. `globals.css`, `app/layout.tsx`, root brand
files, `app/(app)/**`, `app/api/**`, `proxy.ts`, `components/ui/**`,
`components/waitlist-form.tsx`, `next.config.ts`, `package.json`, `bun.lock`
and `components.json` are all absent from the diff. The one `lib/` edit is
`lib/analytics/events.ts` at 11 insertions and 0 deletions.

The `/` collision was handled as a single atomic commit, verified directly
rather than taken on trust.

<details>
<summary>Issues (4)</summary>

1. **`blog_post_viewed` area is a placeholder** — mapped to `"system"` instead
   of a marketing area because widening the `FeatureArea` union would mutate an
   existing declaration, which the spec's additive carve-out forbids. Flip to
   `"marketing"` once the app agent widens the union. Non-blocking; a one-word
   diff with no call-site change.
2. **OG PNG never visually inspected** — finding 6's fix asked for "the
   rendered PNG was eyeballed at 1200×630" in the handoff's manual list; the
   handoff instead discloses it under "Not verified". One look at
   `/opengraph-image-pwu6ef` closes it. Non-blocking.
3. **Marketing signups are attributed to the app host** —
   `waitlist_joined` hardcodes `source: "app_domain"` server-side, so the
   marketing dialog (now the primary signup surface) is indistinguishable from
   an app-host signup in PostHog. App-side fix, correctly filed as a request.
4. **`InlineCode` renders a bare numeral without `tabular-nums`** — post 2's
   "lands very close to `1`" is `font-mono` via the code primitive but not
   tabular. Code formatting rather than a figure in a column; nit only.

</details>

<details>
<summary>Details</summary>

### The two user non-negotiables

The removed section is gone and stayed gone. The landing page composes five
blocks and the handoff's G6 grep for the section's copy returns nothing. Two
single lines of restraint copy survive — the hero's "Cantle is a comparison
layer. It never moves or refinances a position for you." and the footer's
"Cantle compares borrow terms. It is not investment advice." Neither is a
section, neither carries a heading, and both are product-rule statements that
`product.md` requires rather than the removed block's content.

The waitlist button is in the navbar at every width. `site-header.tsx` renders
`<WaitlistDialog trigger="nav" />` outside the `sm:hidden` wrapper that gates
the hamburger, so the narrow-viewport row is logo + waitlist CTA + hamburger.
`trigger` feeds analytics only and never changes behaviour, which is what lets
one component serve four call sites without branching.

There is no inline form. `WaitlistForm` is imported in exactly one place —
`waitlist-dialog.tsx` — and the dialog adds no validation, no fetch, no error
handling, and never reads the form's state. That last property is what makes
the "no email in any event" rule structural rather than aspirational: the only
value the dialog can emit is `trigger`.

### Dialog behaviour was verified by execution, not asserted

`modal`, `initialFocus` and `finalFocus` are all left at Base UI's defaults,
which is the right call — the defaults *are* the focus trap, the scroll lock,
the inert backdrop, focus-into-the-input on open, and focus-back-to-trigger on
close. Nothing is hand-rolled; there is no keydown listener and no manual
portal.

The handoff's CDP check exercises all three triggers from the keyboard with a
real `Input.dispatchKeyEvent`, and asserts: `role="dialog"` present, focus
lands on the email input, `aria-labelledby` resolves to a *visible* element
reading exactly "Join the Cantle waitlist", `aria-describedby` resolves to the
description, focus stays inside across eight consecutive Tabs, and Escape
closes with `document.activeElement` being the exact trigger that opened it —
checked by object identity, not by description. 90/90 checks passed against
both a production build and dev. Running it twice is the part that matters:
dev is where Strict Mode's double-invoked effects and a hydration mismatch
would surface.

One honest correction is recorded in the handoff: the original short-viewport
assertion ("the viewport scrolls it") failed at 375×400 because the popup fits
there with nothing to scroll, so the overflow branch was moved to 375×260
where `scrollHeight=370 > clientHeight=260`. Fixing the assertion rather than
the code is the correct resolution.

### No invented numbers

`what-we-compare.tsx` is the load-bearing piece. It declares two arrays of
strings and renders a native `<table>` with `scope="col"` / `scope="row"`
headers and a `PendingCell` for every data cell:

```tsx
<td className="border-t border-border px-4 py-2 font-mono tabular-nums text-sm text-muted-foreground">
  <span aria-hidden>—</span>
  <span className="sr-only">Live at launch</span>
</td>
```

The mono/tabular classes sit on the `<td>` rather than inside a `<Num>`, so the
column keeps its width when a real value replaces the dash. The caption reads
"Live terms appear here at launch. Nothing on this page is estimated."

Both blog posts talk about rates at length without quoting one. Post 2 explains
the basis mismatch and shows the conversion as code —
`Math.expm1(bps / 10_000)` — where `10_000` is the basis-point unit, not a
figure. Its only numerals are `XSTOCKS.length`, and `jupiterCount` /
`kaminoOnlyCount` computed from `isKaminoOnly`, all through `<Num>`. Post 1's
one numeral is `XSTOCKS[0].decimals`, read from the registry rather than typed
as `8` so even that fact cannot drift. The OG card draws two strings and an
accent bar — no figure.

### Registry derivation

```
lib/jupiter/xstocks.ts
  ├─ XSTOCK_CATEGORIES ──► group order + labels
  ├─ XSTOCKS ────────────► rows (filtered by category), .length
  └─ isKaminoOnly(x) ────► the chip, and kaminoOnlyCount
                              │
                   supported-xstocks.tsx
                   hero.tsx
                   content/blog/*.tsx
```

The chip is gated on `isKaminoOnly(x)` and carries the words "Kamino only", so
meaning never rests on colour. The summary line was reworded to "…of them on
Kamino alone." precisely so the tag string stays unique and finding 2's grep
can be a real gate; it prints `1`.

The ticker logo is `alt="" aria-hidden` with the symbol text beside it, which
is the correct treatment for a decorative image whose adjacent text already
names the thing. The handoff's DOM check still confirms all ten `<img>`
elements carry an `alt` attribute.

### Theme lock

My one spot-check targeted a specific gap in the handoff's evidence rather than
re-running its greps: G1 matches literal hex and `[a-z](-|:)\[` arbitraries,
which by finding 10's own analysis catches neither a named white utility nor a
line-leading `[&_…]` variant. Grepping
`text-white|bg-white|border-white|fill-white|ring-white|\[&|#[0-9a-fA-F]{3}|dark:|next/font|font-heading`
across `components/marketing/**`, `content/**` and `app/**` returns nothing
inside the run's files — the only hits are `opengraph-image.tsx`'s sanctioned
hex, plus `app/layout.tsx` and `app/(app)/waitlist/page.tsx`, both pre-existing
and both absent from the diff.

Text on violet is handled by not putting any text on violet: the OG accent bar
is a childless 160×8 div, and the `Chip` accent variant pairs `bg-accent` with
`text-accent-foreground`. The primary `Button` comes from
`components/ui/button.tsx`, untouched.

`nav-link.tsx` and `text-link.tsx` both exist for one reason worth recording:
`globals.css`'s `*` rule sets `outline-ring/50`, which is not a focus-visible
ring, so a bare `next/link` shows no keyboard focus at all. Both wrappers
destructure `className` out and merge through `cn` so an incoming class cannot
clobber the ring.

### Blog

File-based TSX with no new dependency. `content/blog/index.ts` imports both
post modules directly and feeds both the index page and
`generateStaticParams`, so the two cannot disagree about which posts exist.
Sorting is `localeCompare` on `YYYY-MM-DD`, exact for that format and free of
`Date` parsing.

`formatPostDate` splits the ISO string and indexes a literal month table rather
than touching `Intl` or `toLocaleDateString`, which is the right instinct —
those depend on the runtime's ICU data and are a classic hydration mismatch.
The day stays zero-padded deliberately, since `tabular-nums` equalises figure
widths and not digit counts.

An unknown slug reaches the page function and hits `notFound()`.
`dynamicParams` is left at its default `true` on purpose: setting it to `false`
would reject the request at the routing layer, where the page function never
runs, and the branded 404 would then exist only in `next dev`. Verified 404 on
both dev and the production build.

`generateMetadata` returns `alternates: { canonical: null }` on a miss, which
stops the 404 inheriting the layout's `"/"` canonical — `alternates` is
replaced per segment, so returning only a title would leave a 404 claiming the
landing page as its canonical.

`registry.test.ts` covers slug uniqueness, the kebab-case charset that makes an
exact registry match sufficient validation, ISO date shape, strict newest-first
ordering, case-sensitive lookup, unknown-slug `undefined`, and the formatter at
both ends of the month table.

**Not tested:** a real submission through the waitlist form (no row written —
`DATABASE_URL` may point at production and that needs the user's go-ahead); a
real screen reader (ARIA is asserted by DOM relationship, not by listening to
VoiceOver); the real `cantlefinance.xyz` / `app.cantlefinance.xyz` hostname
split, since `.env.local`'s `NEXT_PUBLIC_APP_HOSTNAME` override makes the
local app-host branch unreachable without editing a file the spec doesn't own.
All three are disclosed in the handoff with reasons rather than glossed.

### Analytics

Both new events are catalog-first: `waitlist_dialog_opened: { trigger: WaitlistTrigger }`
and `blog_post_viewed: { slug: string }` each have an `EventMap` key and a
matching `EVENT_AREA` entry. The diff is 11 insertions and 0 deletions —
`FeatureArea` and `waitlist_joined` are untouched, so the carve-out's
additive-only term holds literally.

`blog_post_viewed` sits under `"system"` with a comment saying why. Widening
`FeatureArea` to add `"marketing"` would edit an existing declaration, which
the carve-out forbids, and would reflow a two-line declaration into eight in a
non-prettier-ignored file. Taking the placeholder and documenting it is the
right trade; the follow-up is a one-word diff with no call-site change, since
`feature_area` is derived from `EVENT_AREA` inside `commonProps`.

Neither call site guards on a PostHog key, which is correct — `capture()`
already no-ops without `NEXT_PUBLIC_POSTHOG_KEY` and swallows its own errors.
`blog-post-view.tsx` deliberately omits a `useRef` latch, accepting the dev
double-fire from Strict Mode rather than hiding it, since `app_env` already
separates dev from production in PostHog.

No email or email-derived value can reach an event: the dialog emits only
`trigger` and never reads the form's state, and the view beacon emits only
`slug`.

### Findings 2–19

All eighteen are addressed in code or recorded with a stated justification.
Spot-verified by reading the files: size="default" on both `Dialog.Close`
buttons (3); `SectionProps` with optional `id`, `as`, `className` and
`aria-labelledby` omitted rather than dangling when `id` is unset, footer
pinned to `border-t border-border py-16` (4); `nav-link.tsx` created and
assigned to the header nav, mobile-nav items, footer links, logo link and
`PostCard` title (5); the OG tree and all three strings pinned with
`display: flex` on every multi-child container and no `#F7F7F7` (6); three
`aria-label`'d navs (7); `bg-popover text-popover-foreground` (8);
`flex flex-col gap-4` with Close in a trailing `flex justify-end` (9);
`list-none` on the how-it-works `<ol>` (12); `font-heading` absent (13); dates
moved to `2026-10-05` / `2026-10-06` (17); `justify-stretch` dropped (19).

Two deviations are worth naming because they change a finding's own terms
rather than just its implementation. Finding 11's `font-mono` allowlist grew
from three files to five: `supported-xstocks.tsx` because the design pins mono
on the ticker symbol, which is a mono-set identifier and correctly must *not*
go through `<Num>`, and `prose/code.tsx` because code is mono. The handoff is
right that the three-file grep would fail on a correct implementation. Finding
6's second half — eyeball the rendered PNG — was not done; the handoff
discloses it rather than claiming it. The Satori risk that fix guards against
(a container missing `display: flex` producing a valid, wrong PNG) is closed by
reading the file: the outer container and both text divs declare it, and the
accent bar has no children.

Finding 1 was already live before this run — the "Exception (active)" paragraph
is in `.kiro/steering/marketing-app-split.md`, mirrored in `seeker/AGENTS.md`,
and `app/(marketing)/` is out of `.prettierignore`.

### Ownership and the `/` collision

`git diff --name-status` against `75b0316` lists 47 paths: 43 additions under
`app/(marketing)/`, `components/marketing/`, `content/blog/`, `public/brand/`
and the spec folder; one modification (`lib/analytics/events.ts`); one deletion
(`app/page.tsx`). No off-limits path appears. Everything was staged by name —
no `git add -A`, no `git add .` — and all six commits are on `marketing`, none
on `foundation`.

The collision is atomic, verified directly:

```
401368a feat(marketing): landing page at / and remove the placeholder
A	seeker/app/(marketing)/page.tsx
D	seeker/app/page.tsx
```

One create, one delete, one commit. No committed tree ever had two pages
resolving to `/`, and `bun run build` was green before the commit.

One ordering artifact the handoff flags is worth carrying forward: immediately
after `git rm app/page.tsx`, bare `tsc --noEmit` fails on a stale
`.next/types/validator.ts` referencing the deleted route. Running the build
first regenerates it. Run the build before the typecheck when a route is added
or removed.

### App-side requests, correctly left alone

Two real gaps were filed rather than patched, which is the right call since
both live in app-agent files. `proxy.ts`'s app-host branch rewrites only `/`
and passes everything else through, so `app.cantlefinance.xyz/blog` will serve
the light marketing pages on a host meant to be dark — duplicate content on the
wrong surface. And `waitlist_joined` hardcodes `source: "app_domain"`
server-side, so marketing-host signups are mislabelled in PostHog; no
client-side substitute event was invented to paper over it. Both need an
app-side decision.

</details>

<details>
<summary>File map</summary>

- `app/(marketing)/layout.tsx` — chrome, skip link, metadata base and the
  single `openGraph` declaration
- `app/(marketing)/page.tsx` — the five landing blocks
- `app/(marketing)/not-found.tsx` — branded 404 inside the group
- `app/(marketing)/opengraph-image.tsx` — 1200×630 card, the one sanctioned-hex
  TSX
- `app/(marketing)/blog/page.tsx`, `blog/[slug]/page.tsx` — index and post
  route with `generateStaticParams` + `notFound()`
- `app/page.tsx` — deleted, in the same commit that adds the group's `page.tsx`
- `components/marketing/*` — chrome (header, mobile nav, footer), primitives
  (section, card, chip, num, nav-link, text-link, logo), landing blocks, both
  dialogs, blog view components
- `components/marketing/prose/*` — post typography, no `@tailwindcss/typography`
- `content/blog/*` — registry, two posts, registry tests
- `lib/analytics/events.ts` — +11/-0, two events and one trigger union
- `public/brand/*.svg` — three press marks

Full diff: `git diff 75b0316..HEAD`

</details>
