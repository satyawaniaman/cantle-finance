## Handoff marketing-site

Spec: `cantle-marketing-site`. Branch: `marketing` (verified `marketing` at
start and at finish; nothing was committed to `foundation`, nothing pushed,
nothing force-pushed, no rebase). Every `bun` command ran from `seeker/`.

### Commits, in order

| # | SHA | Message |
|---|---|---|
| C1 | `9d41a15` | `feat(marketing): catalog waitlist dialog and blog view events` |
| C2 | `335a11a` | `feat(marketing): brand mark and press assets` |
| C3 | `9dad8cd` | `feat(marketing): marketing chrome, primitives, and landing sections` |
| C4 | `401368a` | `feat(marketing): landing page at / and remove the placeholder` |
| C5 | `3b2f09f` | `feat(marketing): file-based blog with two posts` |
| C6 | this commit | `docs(marketing): handoff for cantle-marketing-site` |

Everything was staged by name. No `git add -A`, no `git add .`.

### Files changed

**Deleted (the `/` collision):** `seeker/app/page.tsx` — **carried by C4**,
the same commit that adds `seeker/app/(marketing)/page.tsx`. `git show --stat
401368a` confirms one `create` and one `delete` in that single commit, so no
committed tree ever had two pages resolving to `/`. `bun run build` was green
before the commit was made.

**Edited (additive carve-out):** `seeker/lib/analytics/events.ts` —
`git diff --numstat` showed `11 0` (eleven insertions, **zero** deletions).

**Created:**

```
seeker/app/(marketing)/layout.tsx
seeker/app/(marketing)/page.tsx
seeker/app/(marketing)/not-found.tsx
seeker/app/(marketing)/opengraph-image.tsx
seeker/app/(marketing)/blog/page.tsx
seeker/app/(marketing)/blog/[slug]/page.tsx
seeker/components/marketing/{cantle-logo,section,card,chip,num,text-link,nav-link}.tsx
seeker/components/marketing/{site-header,mobile-nav,site-footer}.tsx
seeker/components/marketing/{hero,how-it-works,what-we-compare,supported-xstocks,waitlist-band}.tsx
seeker/components/marketing/{waitlist-dialog,blog-post-view,post-date,post-card}.tsx
seeker/components/marketing/prose/{index.ts,prose,heading,text,list,code,callout}.tsx
seeker/content/blog/{index.ts,registry.test.ts}
seeker/content/blog/{borrow-against-an-xstock,two-protocols-two-rate-bases}.tsx
seeker/public/brand/{cantle-mark,cantle-wordmark,cantle-mark-mono}.svg
.kiro/specs/cantle-marketing-site/checks/marketing-dom-check.mts
.kiro/specs/cantle-marketing-site/handoffs/marketing-site.md
```

No file outside the ownership list was created, edited, renamed, deleted,
formatted, staged, checked out, restored, or stashed.

### Done_Gate

Baseline recorded on the untouched tree first, so a pre-existing failure would
have been distinguishable from one I caused. There were none.

| Gate | Baseline | Final |
|---|---|---|
| `bun run typecheck` | ✅ exit 0 | ✅ exit 0 |
| `bun run lint` | ✅ exit 0 | ✅ exit 0 |
| `bun run format` → `format:check` | ✅ "All matched files use Prettier code style!" | ✅ same |
| `bun test` | ✅ 82 pass / 0 fail | ✅ **93 pass / 0 fail**, 194 expect() calls, 7 files |
| `bun run build` | ✅ exit 0 | ✅ exit 0 |

**No gate failure originated outside my files**, so nothing was listed-and-left.

One ordering artifact worth knowing, because it looks like a failure and is
not: immediately after `git rm seeker/app/page.tsx`, `bun run typecheck`
reported `.next/types/validator.ts(71,39): error TS2307: Cannot find module
'../../app/page.js'`. `tsconfig.json` includes `.next/types/**/*.ts`, and
those types were still the pre-deletion build's. The following `bun run build`
regenerated them and typecheck went back to exit 0 (re-verified:
`grep -c "app/page.js" .next/types/validator.ts` → `0`). Run the build before
the typecheck when a route is added or removed.

Final build route table:

```
┌ ○ /
├ ○ /_not-found
├ ƒ /api/spike/build
├ ƒ /api/waitlist
├ ○ /blog
├   /blog/[slug]
│ ├ ● /blog/two-protocols-two-rate-bases
│ └ ● /blog/borrow-against-an-xstock
├ ○ /opengraph-image-pwu6ef
├ ○ /spike
└ ○ /waitlist
```

`/` and `/blog` are `○` (static), both posts are `●` (SSG via
`generateStaticParams`). Invariant 8 holds.

### Invariant gates — actual output

Run from `seeker/` with `/usr/bin/grep` by absolute path (this shell aliases
`grep` to ripgrep, which rejects `-E` alongside `--include`). Nothing on
stderr on any of them.

```
### G1 — no raw hex, no arbitrary values (expect nothing)
<no output>

### G2 — one waitlist form implementation (expect nothing)
<no output>

### G3 — the "Kamino only" tag string (expect 1)
1

### G4 — openGraph declared in exactly one segment (expect one line, in layout.tsx)
app/(marketing)/layout.tsx:50:  openGraph: { type: "website", siteName: "Cantle" },

### G5 — font-mono allowlist
components/marketing/post-date.tsx
components/marketing/what-we-compare.tsx
components/marketing/supported-xstocks.tsx
components/marketing/num.tsx
components/marketing/prose/code.tsx

### G6 — the removed section never reappears (expect nothing)
<no output>

### G7 — no hardcoded ticker symbol (expect nothing)
<no output>

### G8 — no dark: variants (expect nothing)
<no output>

### G9 — no new font wiring (expect nothing)
<no output>
```

G1, G4 and G8 each failed on the first run **because of my own prose
comments**, not code: a comment containing `if (openGraph)`, one containing
`` `dark:` ``, and two containing the literal `"Kamino only"`. All four were
reworded. Worth recording because it is a trap for the next agent: these gates
are text greps, so the forbidden strings cannot appear in comments either.

### Verified by execution

**HTTP sweep, dev server** (`localhost:3000`) and **production**
(`bun next start -p 3001`, a build of the final tree):

| Request | dev | production |
|---|---|---|
| `/` | 200, h1 "Borrow USDC against your xStocks without selling.", no error overlay | 200 |
| `/blog` | 200, h1 "Blog" | 200 |
| `/blog/borrow-against-an-xstock` | 200, h1 is the post title | 200 |
| `/blog/two-protocols-two-rate-bases` | 200, h1 is the post title | 200 |
| `/blog/does-not-exist` | **404** | **404** |
| `/opengraph-image-pwu6ef` | 200 | **200 `image/png`** |

OG/social tags asserted on **two** routes, which is the check that catches a
stray declaration below the layout:

- `/` → `og:image` and `twitter:image` both present, both
  `https://cantlefinance.xyz/opengraph-image-pwu6ef?2eb583df608eae97`;
  `og:title` = the site default; `<link rel="canonical" href="https://cantlefinance.xyz">`.
- `/blog/two-protocols-two-rate-bases` → `og:image` **and** `twitter:image`
  both present and identical to the above; `og:title` =
  `"Two protocols quote borrow rates two different ways · Cantle"` — **the
  post's own title through the template, not the site default**, which is the
  other half of the `inheritFromMetadata` mechanism; canonical =
  `https://cantlefinance.xyz/blog/two-protocols-two-rate-bases`.
- The unknown-slug 404 emits `<meta name="robots" content="noindex">` and no
  canonical pointing at `/`.

**DOM / a11y / responsive, by CDP** — `bun .kiro/specs/cantle-marketing-site/checks/marketing-dom-check.mts <origin>`,
driving the already-cached `chrome-headless-shell` over CDP with Bun's
built-in WebSocket. **No dependency was added and nothing was installed.**

- Against production (`:3001`): **90/90 checks passed, exit 0**.
- Against dev (`:3000`): **90/90 checks passed, exit 0**. Running it twice
  matters: dev is the pass that exercises Strict Mode's double-invoked effects
  and is where a hydration mismatch would surface, which is the specific
  failure the locale-free `formatPostDate` exists to prevent. There was none.

What it asserted, all by execution:

- **All three landing waitlist triggers** (nav, hero, closing band), each
  activated from the keyboard (`.focus()` then a real `Input.dispatchKeyEvent`
  Enter): the popup opens with `role="dialog"`; focus moves into it and lands
  on the **email input**; `aria-labelledby` resolves to a *visible* element
  whose text is exactly "Join the Cantle waitlist"; `aria-describedby`
  resolves to the description; focus stays inside the popup across 8
  consecutive Tabs; **Escape closes it and `document.activeElement` is the
  exact trigger that opened it** (verified by object identity, not by
  description).
- **Mobile nav at 375px**: hamburger accessible name is "Open menu"; opening
  moves focus inside; the popup's `<nav>` is `aria-label="Main"`; clicking
  "How it works" closes the menu, leaves
  `getComputedStyle(document.body).overflow` = `visible` (**scroll unlocked**,
  the regression the HIGH review finding was about), sets `location.hash` to
  `#how-it-works`, and leaves that heading at `top=128` — clear of the 57px
  sticky bar.
- **The 640px switch**: hamburger visible at 375 and 600, **not** visible at
  640 and 1280; the nav waitlist CTA visible at all four.
- **No horizontal overflow** at 375 / 600 / 640 / 1280 on `/`, `/blog` and a
  post — twelve measurements, `scrollWidth === innerWidth` in every one.
- **Short viewport**: at 375×400 the popup is 338px and fits, with the title
  at `top=41` and Close fully visible, and `Dialog.Viewport` carries
  `overflow-y: auto`. The original assertion ("the viewport scrolls it")
  failed here and the assertion was wrong, not the code — nothing to scroll.
  The overflow branch is therefore exercised at **375×260**, where
  `scrollHeight=370 > clientHeight=260`, the title is reachable at
  `scrollTop 0`, and Close is reachable at the scroll end.
- **Structure, per page** on `/`, `/blog` and both posts: exactly one `<h1>`;
  no skipped heading level; every `<nav>` has a non-empty `aria-label`
  (`[Main|Footer]` on every page); every `<img>` has an `alt` attribute (10
  images on `/`, the ticker logos); the skip link is the **first** focusable
  element and becomes visible on focus (`width=98`, `position=fixed`).
- **The branded 404**: renders `h1` "That page doesn't exist." inside the
  marketing chrome (`<header>` and `<footer>` both present, both navs
  labelled).
- Screenshots in `/tmp/marketing-shots/` (landing at 375/600/640/1280, the
  open mobile nav, the popup at 375×400 and 375×260, the 404). Reviewed
  by eye at 1280 and 375.

**The OG PNG** was fetched from the production server and served
`200 image/png`; `og:image:width`/`height` are `1200`/`630`. The rendered card
was **not** opened as an image and eyeballed at 1200×630 — see "Not verified".

### Not verified, and why

- **The OG PNG was not visually inspected.** It builds, it serves as a PNG,
  and the dimensions come back right, but nobody looked at the rendered card.
  Satori silently drops what it cannot lay out, so a container missing
  `display: flex` would produce a valid, wrong PNG. One manual look at
  `/opengraph-image-pwu6ef` closes it.
- **The real `cantlefinance.xyz` / `app.cantlefinance.xyz` hostname split.**
  Everything was checked against `localhost`. `.env.local` sets
  `NEXT_PUBLIC_APP_HOSTNAME=app.cantle.local:3000`, so plain `localhost` is
  neither host as far as `proxy.ts` is concerned and passes straight through —
  which is why the landing page was directly reachable. I did not edit
  `.env.local` or `proxy.ts` to make testing easier, and I did not run the
  `Host: app.cantlefinance.xyz` curl, because with that override the local
  app-host branch is unreachable without changing the file.
- **A real screen reader.** The ARIA wiring is asserted by DOM relationship
  (`aria-labelledby` / `aria-describedby` resolving to visible elements with
  the right text), not by listening to VoiceOver.
- **A real submission through the waitlist form.** The dialog is verified to
  mount `WaitlistForm` and the form's own a11y contract was read, but no row
  was written: `migrate:waitlist` and any write need the user's go-ahead and
  `DATABASE_URL` may point at production.

### Findings 2–19

Applied as the code was written, not patched afterwards.

| # | Sev | How |
|---|---|---|
| 2 | MED | `supported-xstocks.tsx` summary reads `<Num>{XSTOCKS.length}</Num> xStocks at launch, <Num>{kaminoOnlyCount}</Num> of them on Kamino alone.` The tag string is now unique and **G3 prints `1`**. |
| 3 | MED | `size="default"` on **both** `Dialog.Close` buttons (`waitlist-dialog.tsx`, `mobile-nav.tsx`). Only `default`, `lg` and `icon` are used anywhere in this work, so no `text-[0.8rem]` or `rounded-[min(...)]` is pulled in. |
| 4 | MED | `SectionProps` is `{ id?, heading, as?: "h1" \| "h2", eyebrow?, className?, children }`; `aria-labelledby` is omitted entirely when `id` is unset, so it never dangles. Footer pinned to `<footer className="border-t border-border py-16">` with the same inner container. Hero uses `as="h1"` with no `id`; the waitlist band uses `className="bg-card"` with no `id`. |
| 5 | MED | New `nav-link.tsx` with a real `focus-visible:ring-3 focus-visible:ring-ring/50` and no underline. Used by the header nav, the logo link, the mobile-nav items, the footer nav, and `PostCard`'s title. `TextLink` kept for in-prose/in-copy links only. The focus ring is asserted by execution (the skip-link check plus the trigger-focus checks). |
| 6 | MED | `opengraph-image.tsx` pins the tree and all three strings: a 160×8 `#AA87FA` accent bar, the headline "Borrow USDC against your xStocks" at 64px `#0A0A0A`, and the subhead "Live borrow terms on Kamino and Jupiter Lend, side by side." at 32px `#0A0A0A` at 70% opacity. `display: flex` is declared on every multi-child container. `alt` agrees with the headline. No `#F7F7F7` — nothing draws a panel. No `fonts` array. |
| 7 | MED | `<nav aria-label="Main">` in the header, `<nav aria-label="Main">` in the mobile-nav popup, `<nav aria-label="Footer">` in the footer. **Asserted by the DOM check on all four pages** and on the 404. |
| 8 | NIT | Both popups are `bg-popover text-popover-foreground`. |
| 9 | NIT | `flex flex-col gap-4` on both `Dialog.Popup`s; `Dialog.Close` sits in a trailing `<div className="flex justify-end">`, not as a full-width button. |
| 10 | NIT | G1's grep is used exactly as `design.md` writes it. Correction recorded: its bracket half is `[a-z](-\|:)\[`, so it catches `-[` and `:[` (`bg-[…]`, `has-data-[…]`, `supports-[…]`) and **not** a bare `[&_…]` variant on its own line. No `[&_…]` variant appears in owned code. |
| 11 | NIT | Invariants 2, 4, 9, 10 all have runnable commands (G2, G3, G4, G5) with their actual output recorded above. G5 uses the five-file allowlist — see the deviation note below. |
| 12 | NIT | `<ol className="grid list-none gap-6 sm:grid-cols-3">`, each `<li>` opening with a `<Num>`. `list-none` stops the browser marker double-numbering. |
| 13 | NIT | `font-heading` appears **nowhere**. `grep -rn 'font-heading' app/\(marketing\) components/marketing content/blog` → no output. |
| 14 | NIT | Pinned copy copied verbatim (layout metadata, `/blog`'s description, `/blog`'s `<h1>` = "Blog", both posts' `meta`, the hero `<h1>`, the table `<caption>`, every cell's empty state, the summary line, the footer advice line, `© Cantle` with no year, `Dialog.Title`, the trigger label, `aria-label="Open menu"`, "Skip to content", the OG strings + `alt`). Executor's call, one sentence each, no figures: `Dialog.Description`, the waitlist band's supporting line, the footer tagline, the 404 line. |
| 15 | NIT | Framed as docs-vs-compiled-CSS. See the breakpoint section below. |
| 16 | NIT | Steering Typography staleness recorded below. |
| 17 | NIT | Dates are `2026-10-05` and `2026-10-06`, both before `PROMPT.md`'s own date, with the one-day gap the strict ordering test needs. The formatter's test cases stay fixed inputs (`"2026-10-07"`, `"2026-10-17"`) and are unaffected. |
| 18 | NIT | Footnote: `text-link.tsx`, `nav-link.tsx`, `card.tsx`, `chip.tsx`, `num.tsx` carry **no** `"use client"` directive. They render on the server from server parents, and they are compiled into the client bundle when `mobile-nav.tsx` or `waitlist-dialog.tsx` imports them. The three files that *are* client code: `waitlist-dialog.tsx`, `mobile-nav.tsx`, `blog-post-view.tsx`. |
| 19 | NIT | Mobile-nav Viewport is `fixed inset-0 flex items-start overflow-y-auto`. `justify-stretch` dropped. |

Finding 1 (HIGH) was already resolved before this run: the steering exception
is live in `.kiro/steering/marketing-app-split.md` ("Exception (active)") and
mirrored in `seeker/AGENTS.md`, and `app/(marketing)/` has been removed from
`.prettierignore`.

### `seeker/lib/analytics/events.ts` — every addition

Eleven inserted lines, zero deleted. `FeatureArea` is **untouched** and is
still two lines. `bunx prettier --check lib/analytics/events.ts` passes, which
proves Prettier wants no reflow.

1. After the `FeatureArea` declaration, before `BorrowRevenueProps`:

   ```ts
   /** Where a waitlist dialog was opened from. Mirrors WaitlistDialog's prop. */
   export type WaitlistTrigger = "nav" | "hero" | "closing_band" | "blog_post"
   ```

2. Inside `EventMap`, after `waitlist_joined`:

   ```ts
   /** One per dialog open. Carries only the trigger -- never an email. */
   waitlist_dialog_opened: { trigger: WaitlistTrigger }
   /** One per blog post view, fired client-side. */
   blog_post_viewed: { slug: string }
   ```

3. Inside `EVENT_AREA`, after `waitlist_joined: "waitlist",`:

   ```ts
   waitlist_dialog_opened: "waitlist",
   // Placeholder area: marketing content has no FeatureArea member yet.
   // Flip to "marketing" once the app agent widens the union (request 6).
   blog_post_viewed: "system",
   ```

`blog_post_viewed` sits under `"system"` as a **commented placeholder**
because widening `FeatureArea` is outside the additive carve-out: it edits an
existing declaration in `seeker/lib/**`, `lib/` is not prettier-ignored so the
83-character line would reflow a 2-line declaration into 8, and it is the one
line in this work guaranteed to merge-conflict on `foundation`. The fix is a
one-word diff with no call-site change, because `feature_area` is derived from
`EVENT_AREA` inside `commonProps`.

**No email, and nothing derived from one, reaches any event, log line, error
message, or URL.** `waitlist-dialog.tsx` passes only `trigger` and never reads
the form's state; `blog-post-view.tsx` passes only `slug`. `capture()` from
`@/lib/analytics/client` is called with no key guard at either site, because
the module already no-ops without `NEXT_PUBLIC_POSTHOG_KEY` and swallows its
own errors.

### Deviations

1. **`Section`'s inner container gained `flex flex-col gap-6`.** The design
   pins it as `mx-auto w-full max-w-6xl px-4 sm:px-6`; all four of those
   utilities are still there and nothing was replaced. Without a rhythm
   mechanism the heading and the body sit flush, since Tailwind's preflight
   gives headings no margin — and finding 4's whole complaint was that blocks
   would otherwise improvise their own vertical rhythm. `gap-6` is on the
   permitted spacing list. The eyebrow is wrapped in a bare `<div>` so the
   `inline-flex` chip hugs its text instead of being stretched by
   `align-items: stretch`.
2. **Section headings carry no `font-medium`**, following the design's pinned
   snippet (`className="text-3xl"`) literally. They render at body weight.
   Flagged because it is a visible typographic choice that a reader might
   expect to be medium; it is one class in one file if the user disagrees.
3. **The ticker card adds `flex-wrap` and steps padding to `p-4`.** The pinned
   `flex min-w-0 items-center gap-2` is intact. The arithmetic: at 375px with
   `grid-cols-2`, a card is ~163px wide; `Card`'s `p-6` leaves 115px of
   content, and a 32px logo + a mono symbol + a name + an 82px "Kamino only"
   chip cannot share that line. `p-4` (on the 8px scale, merged over `p-6` by
   `cn`, which D7 sanctions) plus `flex-wrap` lets the tag drop to its own
   line instead of fighting for width. No horizontal overflow at any of the
   four widths — asserted by execution.
4. **How-it-works ordinals are `<Num>{index + 1}</Num>`** rather than literal
   `<Num>1</Num>` / `2` / `3`. Same rendered output, derived from the array.
5. **The `font-mono` allowlist is five files, not finding 11's three.** G5
   lists `num.tsx`, `post-date.tsx`, `what-we-compare.tsx`,
   `supported-xstocks.tsx`, `prose/code.tsx`. The last two are required by the
   design itself: block 5 pins `font-mono` on the ticker symbol (a mono-set
   identifier, not a numeral — it must **not** go through `<Num>`), and
   `prose/code.tsx` is mono because code is mono. **Finding 11's three-file
   grep would fail on a correct implementation.** Each exception is stated in
   a comment in `num.tsx`.
6. **The skip link uses `py-2`, not `py-1`.** The design permits `py-1` only
   for a chip's vertical padding, so the link stays on the 8px scale.
7. **Post 1 reads `decimals` from the registry** (`XSTOCKS[0].decimals`)
   instead of typing `8`, so even that registry fact cannot drift. It renders
   through `<Num>`.
8. **OG image placement deviates from `PROMPT.md` §1 deliverable 3**, which
   asked for the OG image in `public/brand/`. It is
   `app/(marketing)/opengraph-image.tsx` instead, because the file convention
   generates the `og:image` and `twitter:image` tags itself — a static PNG in
   `public/brand/` would need both hand-written with an absolute URL and would
   not participate in the resolver chain the layout depends on. `public/brand/`
   still holds the three press SVGs, so the deliverable's intent is met; only
   the OG image moved. `PROMPT.md` outranks the design's own preference, so
   this is surfaced rather than left silent.

### Things the next person should know

- **The OG route path carries a hash: `/opengraph-image-pwu6ef`, not
  `/opengraph-image`.** Plain `/opengraph-image` returns **404** on both dev
  and production. The design and plan both expected the unhashed path. The
  emitted `og:image` URL is `…/opengraph-image-pwu6ef?2eb583df608eae97`, so
  assert on the `/opengraph-image` **prefix**, never an exact string.
- **The 404 response is streamed; the content routes are not.** `/`, `/blog`
  and both posts ship `<header>`, `<footer>`, the `<h1>` and both labelled
  `<nav>`s in the initial HTML. For `/blog/does-not-exist` the chrome arrives
  in the RSC flight payload instead and is rendered on hydration — so a
  `curl | grep '<header'` on the 404 finds nothing even though the page is
  correct. Verified correct in a real browser by the DOM check. The status is
  still **404** on the production build, which is the better half of
  `not-found.md`'s streamed/non-streamed caveat, so nothing was engineered
  around.
- **`public/brand/*.svg` duplicates `cantle-logo.tsx`'s geometry and nothing
  enforces that they stay in sync.** Both path strings are repeated by hand in
  three SVGs. A comment in each file says so.
- **`opengraph-image.tsx` and `public/brand/*.svg` are the only files with
  literal hex**, and both are outside the browser's CSS context: Satori cannot
  resolve the theme's `oklch()` custom properties, and a standalone SVG has no
  CSS to resolve them from. G1 excludes the first in its own pipeline and
  never reaches the second (it only globs `.ts`/`.tsx` under three
  directories).
- **The brand mark is a taste call, not a derived fact.** Nothing in the repo
  specified a mark (`public/` held only `logos/` and a `.gitkeep`). It is a
  1px hairline ring with one violet circular segment — a *cantle* being a
  segment cut from a circle. It was rendered and eyeballed at 24px and 192px.
  Replacing it is one component plus three SVGs and touches nothing else.
  **The user may well want it swapped.**
- **An unmatched marketing URL still gets Next's default 404** (which follows
  `prefers-color-scheme` and can render dark on a host forced light). Only the
  *root* `app/not-found.tsx` covers that, and it is outside this spec's
  ownership. `app/(marketing)/not-found.tsx` only catches `notFound()` thrown
  inside the group.
- **`app/(marketing)/` is now format-covered**, because `.prettierignore` no
  longer lists it (the line is a comment explaining the exception). So
  `design.md`'s formatting-coverage table and its "keep class lists short
  enough to order by hand" note are **stale** — `prettier-plugin-tailwindcss`
  sorts class strings in the route group like any other source.
- **The React Query devtools button and the Next devtools badge appear in the
  production screenshots.** That is `.env.local`'s
  `NEXT_PUBLIC_APP_ENV=development` reaching a production build on my machine,
  gated in `app/providers.tsx` — an app-agent-owned file. Not a marketing
  defect and not mine to change.
- **23 console entries on every marketing page come from Privy**, not from
  marketing code: `Framing 'https://auth.privy.io/' violates … frame-ancestors`
  followed by `postMessage` origin failures. `app/providers.tsx` mounts
  `PrivyAuthProvider` and `app/layout.tsx` wraps **both** route groups in it,
  so a visitor reading the blog downloads the Privy SDK and React Query for a
  page with no wallet and no queries. Both files are app-agent-owned. The DOM
  check counts these separately, prints them, and does not let them mask a
  real warning — with them excluded, marketing code produces **zero** console
  errors or warnings on dev and production alike.

### Breakpoint: 640px, not 600px

`sm:` fires at **640px**. No `--breakpoint-*` is declared in `app/globals.css`
(read in full) or in `node_modules/shadcn/dist/tailwind.css`, so Tailwind 4's
default `sm: 40rem` governs. `design.md` §Breakpoint and `PROMPT.md` §4 both
say 600px and are wrong about the compiled CSS. **`.kiro/steering/design.md`
has since been corrected** and now states 640px with the same reasoning, so
the only remaining stale copies are the two spec documents.

This is docs-vs-implementation, not steering-vs-spec. `globals.css` is
off-limits, so no CSS was touched and no `--breakpoint-sm` override was added
(it would move every existing `(app)` screen too). The work targets 640 and
was reviewed at **375 / 600 / 640 / 1280**, which brackets the switch either
way: the hamburger is present at 375 and 600 and absent at 640 and 1280,
asserted by execution. Non-blocking; nothing in the layout depends on which
number the documents end up carrying.

### Steering Typography was stale; it is now correct

`.kiro/steering/design.md`'s Typography section used to claim Lora and
Merriweather were "still wired in `app/layout.tsx` and still mapped in
`globals.css`". Both are gone: `app/layout.tsx` declares only `Geist` and
`Geist_Mono`, and `globals.css` maps no serif variable. The steering file has
since been amended and now says "No serif" explicitly, with a note that the
earlier draft was wrong — so there is nothing left to fix there. Recording it
because `design.md` still cites the stale wording, and because **no serif is
used anywhere in this work** and **no `next/font` import was added** (G9
prints nothing).

### Dependencies

**None added, and none wanted.** `package.json` and `bun.lock` were never
opened for writing. Everything needed was already installed: `@base-ui/react`
1.8.0 for both dialogs, `next/og` for the card, `@tabler/icons-react` for the
four icons, `cn` + `class-variance-authority` for class merging and variants.

The one place a dependency would normally have been reached for — DOM testing,
since `jsdom`, `happy-dom` and `@testing-library/*` are all absent — was
solved by driving the already-cached `chrome-headless-shell` over CDP with
Bun's built-in WebSocket. No install, and the script sits outside `seeker/` so
`tsc`, `eslint` and `prettier` never see it.

### Requests for the app agent — their files, not fixed here

Neither was edited, staged, checked out, restored, or stashed. Both are
non-blocking.

1. **`proxy.ts` leaves marketing routes reachable on the app host.** The
   app-host branch is `if (pathname !== "/") return NextResponse.next()`, so
   it rewrites only `/` and passes everything else through —
   `app.cantlefinance.xyz/blog` and `/blog/<slug>` will serve the marketing
   pages. That is duplicate content on the wrong surface: `(marketing)` is
   light and the app host is meant to be dark. `/opengraph-image-pwu6ef` and
   `(dev)/spike` have the same exposure. The reverse direction is already
   handled (the marketing host 307s `APP_PATHS` to the app host), so only this
   half is missing. Proposed: on the app host, 307-redirect any path not in
   `APP_PATHS` to the marketing host, mirroring the existing rule. **It needs
   an app-side decision**, because the app host must keep serving
   extensionless metadata routes like `/icon`, which is exactly why the
   passthrough was written that way. Owner: app agent, `proxy.ts`.

2. **`waitlist_joined` hardcodes `source: "app_domain"`.** The route handler
   emits it server-side with that literal, so a signup from the marketing
   landing dialog is indistinguishable from an app-host one in PostHog — and
   the marketing dialog is now the primary signup surface. Fixing it means
   widening the `EventMap` entry to
   `source: "app_domain" | "marketing_site"` and having the route derive the
   value from the request (the `Origin`/`Referer` host, or a field
   `WaitlistForm` sends). **Both halves are app-side** — `app/api/waitlist/route.ts`
   and the event shape — which is why no client-side substitute event was
   invented to paper over it. Until it lands, marketing-host signups are
   recorded as `app_domain`, and that is documented rather than hidden.

Also outstanding from `design.md` §Requests, unchanged and still app-side:
`FeatureArea` needs a `"marketing"` member (request 6, above); an `onSuccess`
callback on `WaitlistForm` would let the dialog close itself after a
successful signup (request 3 — the form was **not** forked to add it); root
`app/not-found.tsx` (request 5); and moving `PrivyAuthProvider` /
`QueryClientProvider` out of the root `Providers` into `app/(app)/layout.tsx`
(request 4).

### Open questions

None blocking. Two judgement calls the user may want to overrule, both cheap
to change: the brand-mark geometry (one component plus three SVGs), and
section headings rendering at body weight rather than `font-medium`.

### Cleanup

The production server I started on port 3001 was shut down (0 listeners
remain). **A dev server on port 3000 was already running when this work
started — it predates the session by seven hours and is not mine, so it was
left alone.**
