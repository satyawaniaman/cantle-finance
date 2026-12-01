# Design: Cantle marketing route group

> **Superseded (2026-10-29).** There is no separate marketing site. The
> steering exception this spec relied on, the user-owned paths, and the
> two-host routing are replaced by `.kiro/steering/single-app.md`; the theme
> is replaced by `.kiro/steering/design.md`. The pages it built are now
> content routes inside the one app. Kept for history only.

Spec id: `cantle-marketing-site`. Branch: `marketing` (already checked out in
the main working tree — re-verified this pass: `git branch --show-current` →
`marketing`).

**Requirement source.** There is no `requirements.md` for this spec; the
directory holds `PROMPT.md` and this file. The authority is, in order:
`PROMPT.md` §1 "Deliverables" and its boundary map, the always-included
Steering_Docs (`product.md`, `design.md`, `marketing-app-split.md`, `tech.md`,
`analytics.md`), and the user's two corrections — **drop the "what Cantle
doesn't do" section** and **the waitlist is a popup with its button in the
navbar**. Where those conflict, the user's corrections win, then `PROMPT.md`.

## Ownership note

`seeker/AGENTS.md` and `.kiro/steering/marketing-app-split.md` mark
`app/(marketing)/**` and `public/brand/**` user-owned. **`PROMPT.md` overrides
that for this spec** and assigns those paths here — §1 "Files you own" lists
`seeker/app/(marketing)/**`, `seeker/components/marketing/**`,
`seeker/content/**`, and `seeker/public/brand/**`, and §2's boundary map repeats
all four with owner "**marketing**". The same §1 authorises the
`lib/analytics/events.ts` carve-out in its "Analytics" paragraph: "if you need a
new event, add the entry (it's additive, so it merges cleanly) and note it in
your handoff."

That citation matters because both `AGENTS.md` and `marketing-app-split.md` say
the opposite, so the override has to be traceable to a document rather than to
a recollection. The user's two recorded corrections (drop the "what Cantle
doesn't do" section; the waitlist is a popup with its button in the navbar)
change content, not ownership — they are not the source of this carve-out.

The `events.ts` carve-out, stated precisely and **narrowly**: **new `EventMap`
keys and new `EVENT_AREA` entries only.** No edit to an existing type
declaration, no widening of an existing union, no change to or removal of an
existing member.

That wording is deliberately tighter than the previous draft's. `PROMPT.md` §1
authorises exactly *"add the entry (it's additive, so it merges cleanly)"*, and
§1 "Files you must NOT touch" lists `seeker/lib/**` outright — so the carve-out
is a narrow exception read against a general prohibition, and it cannot stretch
to cover an edit whose own justification ("it merges cleanly") fails. Two facts
settle it:

- Widening `FeatureArea` would be the **one line in this spec guaranteed not to
  merge cleanly** with the app agent on `foundation`. A carve-out premised on
  clean merges cannot cover the one line that conflicts.
- `lib/` is **not** in `.prettierignore` (verified: it lists `dist/`,
  `node_modules/`, `.next/`, `.turbo/`, `coverage/`, `pnpm-lock.yaml`,
  `.pnpm-store/`, `bun.lock`, `public`, `AGENTS.md`, `app/(marketing)/`). The
  current declaration is two lines:

  ```ts
  export type FeatureArea =
    "auth" | "compare" | "borrow" | "positions" | "system" | "waitlist"
  ```

  Appending `| "marketing"` makes line 2 eighty-three characters against
  `printWidth: 80`, so `bun run format` reflows it to one member per line — a
  2-line → 8-line rewrite of an existing declaration. That is not "new lines
  only".

Consequence, decided: **`FeatureArea` is not touched.** `blog_post_viewed` maps
to the existing `"system"` area with a placeholder comment, and adding
`"marketing"` to `FeatureArea` is **request 6** to the app agent. Details and
the one-line follow-up under "Analytics".

Every
other ownership rule in `marketing-app-split.md` and the task brief stands:
`app/(app)/**`, `app/api/**`, `proxy.ts`, the rest of `lib/**`,
`components/ui/**`, `components/waitlist-form.tsx`, `app/layout.tsx`,
`app/globals.css`, `next.config.ts`, `package.json`, `bun.lock`, and
`components.json` are read-only. A second agent is working those paths on
`foundation`; anything needed there goes into the handoff as a request, never an
edit, `git add`, `git checkout`, `git restore`, or `git stash`.

## No new dependencies

`package.json` and `bun.lock` are off-limits and there is **no approval path**
in this spec. This design needs zero new dependencies. Verified against the
installed tree:

| Need | Satisfied by | Verified |
|---|---|---|
| Dialog with focus trap, Escape, scroll lock, inert backdrop | `@base-ui/react@1.8.0` `Dialog` (`Root`/`Trigger`/`Portal`/`Backdrop`/`Viewport`/`Popup`/`Title`/`Description`/`Close`) | `node_modules/@base-ui/react/dialog/index.parts.d.ts` |
| Dynamic OG image | `next/og` `ImageResponse`, built into `next@16.3.4` | `node_modules/next/og.d.ts`, `dist/compiled/@vercel/og/index.node.js` |
| OG image font | next/og's bundled default is **`Geist-Regular.ttf`** | `dist/compiled/@vercel/og/Geist-Regular.ttf` — so the OG card is already in the locked theme's typeface with **no `fonts` array and no font file reading** |
| Icons | `@tabler/icons-react@^3.48.0`; `IconArrowRight`, `IconArrowNarrowRight`, `IconCheck`, `IconChevronRight`, `IconScale`, `IconWallet`, `IconX`, `IconMenu2` all present | `dist/esm/icons/` listing; `IconMenu2.mjs` confirmed this pass |
| Below-`sm` nav menu | the same `@base-ui/react@1.8.0` `Dialog`. `Drawer`, `Popover`, `Menu` and `NavigationMenu` ship in the same package and were available too — `Dialog` is chosen for a stated reason, not for lack of options | `node_modules/@base-ui/react/` listing; `drawer/index.parts.d.ts`. See "Mobile nav" |
| Class merge / variants | `cn` from the `cn@^0.4.0` package, re-exported by `@/lib/utils`; `class-variance-authority@^0.7.1` | `lib/utils.ts` is literally `export { cn } from "cn"`; both in `package.json` |

Import `cn` from `@/lib/utils`, not from `"cn"` directly — `components/ui/button.tsx`
imports the bare specifier, but `tech.md`'s `@/` alias rule governs new code and
`lib/utils.ts` is the project's seam.

**Verified absent, and what each absence decides:**

| Not installed | Consequence |
|---|---|
| `@next/mdx`, `@mdx-js/*` | blog posts are **`.tsx` modules**, not `.mdx` — see "Blog" |
| `@tailwindcss/typography` | nothing styles raw HTML, so prose needs explicit components — see "Prose primitives" |
| jsdom, `@testing-library/*`, happy-dom | no DOM test infrastructure; dialog focus behaviour and rendered markup are hand-verified — see "Testing" |

`fast-check@4.10.2` *is* a devDependency, but the blog registry is a fixed
two-element array, so example-based `bun:test` cases cover it and property
testing earns nothing here.

Each of those is a decision, not a deferral. If an unavoidable dependency ever
surfaces mid-implementation, stop and file it as a request rather than assuming
one — there is no approval path in this spec.

## Overview

One route group, `app/(marketing)/`, served on `cantlefinance.xyz` in **light
mode** (the root `ThemeProvider` is `forcedTheme="light"`, so the marketing
group needs no theme handling at all and no `dark:` variants anywhere). It
contains a single-page landing route at `/`, a file-based blog at `/blog` and
`/blog/<slug>`, and a build-time dynamic OG card. Every page is a server
component; the only client code **this spec adds** is three small leaves — the
waitlist dialog, the below-`sm` nav menu, and a fire-and-forget blog-view
beacon. All three are `@base-ui/react/dialog` plus a `useState`, or a bare
`useEffect`; none holds data.

That qualifier is load-bearing. `app/layout.tsx` wraps *both* route groups in
`Providers`, which is `ThemeProvider` (next-themes) → `PostHogProvider` →
`PrivyAuthProvider` → `QueryClientProvider`, plus `ReactQueryDevtools` in
development (verified by reading `app/providers.tsx`). So the marketing host
ships Privy's and React Query's client bundles no matter how little client code
lives here. The pages still prerender — none of those providers reads
request-time data — but "static HTML with almost no JS" is not a claim this
design can make, and `app/layout.tsx` is app-agent-owned. It becomes request 4
below, not an edit.

The waitlist is a **dialog**, per the user: "waitlist is going to be a popup on
the page the button will be in the navbar." There is no inline form on the
landing page. One `WaitlistDialog` component is instantiated in **four** places
— the navbar (`site-header.tsx`), the hero (`hero.tsx`), the landing page's
closing band (`waitlist-band.tsx`), and the foot of a blog post
(`blog/[slug]/page.tsx`) — and takes a `trigger` prop purely for analytics.
It wraps the existing `@/components/waitlist-form` — never a fork, never a
copy, so validation, the honeypot, the `aria-live` status region, and the
pending state keep one implementation.

There is **no "what Cantle doesn't do" section.** The user removed it. It must
not reappear in any form, including as a footnote or an FAQ entry. Scope limits
belong in `product.md` and in prose where they are factual claims (for example
"Cantle never moves a position for you"), not as a dedicated section.

**No *figure* on this site is invented** — every rate, ratio, LTV, liquidation
threshold, and liquidity value is either derived from `lib/jupiter/xstocks.ts`
(`XSTOCKS.length`, the `isKaminoOnly` count) or an honest empty state. Ordinals
and dates are not figures: the how-it-works steps are numbered 1–3 and blog
posts carry a publication date, and neither is a claim about the world. There is
no reading-time estimate — see "Blog" for why that field was dropped rather than
hand-typed. The comparison table ships with honest empty states.

## File tree

Paths relative to `seeker/`. Everything below is created by this spec except
the two marked otherwise.

```
app/
  page.tsx                                   DELETED (same commit as (marketing)/page.tsx)
  (marketing)/
    layout.tsx                               server · marketing metadata + chrome + skip link
    page.tsx                                 server · the 5 landing sections (2-6)
    not-found.tsx                            server · the group's only 404 UI, light chrome
    opengraph-image.tsx                      next/og ImageResponse, 1200x630
    blog/
      page.tsx                               server · index, newest first
      [slug]/
        page.tsx                             server · generateStaticParams + generateMetadata
components/marketing/
  site-header.tsx                            server · sticky nav, holds the nav dialog trigger
  mobile-nav.tsx                             "use client" · below-sm nav menu (Dialog-backed)
  site-footer.tsx                            server · chrome + the section anchors again
  cantle-logo.tsx                            server · inline SVG, currentColor + fill-* tokens
  section.tsx                                server · <section> shell: id, eyebrow, h2, body
  card.tsx                                   server · bordered surface primitive
  chip.tsx                                   server · cva chip ("Kamino only", hero eyebrow)
  num.tsx                                    server · the ONLY numeral wrapper (font-mono tabular-nums)
  text-link.tsx                              server · transparent next/link + focus-ring contract
  hero.tsx                                   server · section 2
  how-it-works.tsx                           server · section 3
  what-we-compare.tsx                        server · section 4, the empty-state table
  supported-xstocks.tsx                      server · section 5, derived from the registry
  waitlist-band.tsx                          server · section 6, closing CTA
  waitlist-dialog.tsx                        "use client" · the only stateful client component
  blog-post-view.tsx                         "use client" · fires blog_post_viewed, renders null
  post-date.tsx                              server · <PostDate> wrapper around formatPostDate
  post-card.tsx                              server · one row of the blog index
  prose/
    index.ts                                 barrel: posts import "@/components/marketing/prose"
                                             (also re-exports Num, so posts never hand-roll a numeral)
    prose.tsx                                Prose (article container), Lead
    heading.tsx                              H2, H3
    text.tsx                                 P, Strong
    list.tsx                                 List, ListItem
    code.tsx                                 InlineCode, CodeBlock
    callout.tsx                              Callout (accent surface)
content/blog/
  index.ts                                   BlogPostMeta, BLOG_POSTS, postBySlug, formatPostDate
  registry.test.ts                           registry + date-formatter invariants (bun:test)
  borrow-against-an-xstock.tsx               post 1
  two-protocols-two-rate-bases.tsx           post 2
public/brand/
  cantle-mark.svg                            press copy of the mark (literal locked hex)
  cantle-wordmark.svg                        mark + wordmark lockup
  cantle-mark-mono.svg                       single-colour near-black mark
lib/analytics/events.ts                      EXISTING · additive edit only
.kiro/specs/cantle-marketing-site/
  design.md                                  this file
  handoffs/marketing-1.md                    handoff report
```

`public/brand/` does not exist yet, and `public/` currently holds only
`logos/` (ten PNGs) plus `.gitkeep` — verified. There is no existing Cantle mark
to match, so the mark in "Brand assets" is new geometry.

Not created, deliberately: `robots.ts`, `sitemap.ts`, per-post OG images,
`twitter-image.tsx`, `blog/[slug]/not-found.tsx`, `(marketing)/error.tsx`, and
a swipeable `@base-ui/react/drawer` mobile nav. Reasons in "Edge cases and
deliberate omissions"; the `twitter-image.tsx` decision is settled against
Next's own resolver, not assumed — see "Metadata".

`app/not-found.tsx` is **not** created either, and that is an ownership limit
rather than a choice: it sits outside `app/(marketing)/**`. It is request 5 to
the app agent, because it is the only file that can brand a 404 for a URL that
matches no route at all.

## Routing and the `/` collision

Verified current state: `app/` holds `page.tsx` (the shadcn placeholder),
`layout.tsx`, `providers.tsx`, `globals.css`, `favicon.ico`, `(app)/layout.tsx`,
`(app)/waitlist/page.tsx`, `(dev)/spike/*`, `api/{waitlist,spike}/*`. So `/`,
`/waitlist`, and `/spike` are the only occupied paths; `/blog` is free.

Next 16's route-group doc is explicit: routes in different groups that resolve
to the same URL path "cause an error"
(`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route-groups.md`).
`app/page.tsx` and `app/(marketing)/page.tsx` both resolve to `/`, so the tree
is only valid before the new page exists or after the old one is gone. **There
is never an intermediate committed state with both files.**

Procedure, in order:

1. Build out the rest of the landing-page work first.
   `app/(marketing)/page.tsx` is written **last of the landing-page work**,
   immediately before the collision commit. The blog follows afterwards, in
   commit 4.
2. Create `app/(marketing)/page.tsx` and delete `app/page.tsx` in the working
   tree together: `git rm "seeker/app/page.tsx"` stages the deletion (this is
   an owned deletion, listed in the brief).
3. Run `bun run build`. It must pass, and the output must list `/` as a static
   route from the `(marketing)` group.
4. Stage the new files **by name** (parentheses need quoting:
   `git add "seeker/app/(marketing)/page.tsx" ...`). Never `git add -A`, never
   `git add .`.
5. One commit containing the addition and the deletion.

`proxy.ts` needs no change for the happy path and is read-only here. Verified
behaviour: the marketing host passes everything through except `APP_PATHS`
(`/waitlist`), which 307s to the app host; the app host rewrites `/` to
`/waitlist` and passes everything else through; `localhost` passes everything
through. So after the swap, `cantlefinance.xyz/` serves the landing page,
`cantlefinance.xyz/blog` the blog, `app.cantlefinance.xyz/` the waitlist page,
and `localhost:3000/` the landing page. The app-host passthrough is a real
defect for this work — see "Requests for the app agent".

One caveat for local testing: `APP_HOST` is
`process.env.NEXT_PUBLIC_APP_HOSTNAME || "app.cantlefinance.xyz"`. If
`NEXT_PUBLIC_APP_HOSTNAME` is set to `localhost:3000` in `.env.local`, then
plain `localhost:3000/` rewrites to `/waitlist` and the landing page is only
reachable via the `Host: cantlefinance.xyz` curl. Check that variable before
concluding the landing page is broken locally. Don't edit `proxy.ts` or
`.env.local` to make testing easier.

## Server / client split

| File | Kind | Why |
|---|---|---|
| `(marketing)/layout.tsx`, `page.tsx`, `not-found.tsx`, `blog/page.tsx`, `blog/[slug]/page.tsx` | server | No interactivity, no request-time data. The known routes all prerender. |
| every `components/marketing/*` except three | server | Static markup from static data. Keeps *this spec's* client bundle to the two dialogs and the beacon; the root `Providers` tree is a separate, app-agent-owned cost — see "Overview" and request 4. |
| `waitlist-dialog.tsx` | `"use client"` | Open state, `onOpenChange`, `capture()`. |
| `mobile-nav.tsx` | `"use client"` | `useState` for the controlled `Dialog.Root`; each link closes the menu from its own `onClick`. |
| `blog-post-view.tsx` | `"use client"` | `useEffect` + `capture()`. Renders `null`. |
| `content/blog/*.tsx` | server | Plain components composed from prose primitives. |

Two hard constraints that keep the group statically prerendered: **no
`searchParams`, `cookies()`, `headers()`, or `connection()` anywhere in the
group**, and **no `new Date()` in render**. The second one matters: a
`new Date().getFullYear()` in the footer would be frozen at build time and show
a stale year forever. The footer therefore reads `© Cantle` with no year. Blog
dates are literal ISO strings from the post meta, never `Date.now()`.

Verified against the Next 16 docs that `params` is a Promise
(`03-file-conventions/page.md`: "A promise that resolves to the dynamic route
parameters… you must use `async/await` or React's `use`"; the `opengraph-image`
doc's version history confirms the same for image routes, "`v16.0.0` — `params`
is now a promise"). The dynamic route is typed **explicitly** as
`{ params: Promise<{ slug: string }> }` rather than with the global
`PageProps<'/blog/[slug]'>` helper. The helper is real in 16.3.4 but the same
doc says "Types are generated during `next dev`, `next build`, or with
`next typegen`", and `tsconfig.json`'s `include` reaches those generated types
through `.next/types/**/*.ts` and `.next/dev/types/**/*.ts` — directories that
don't exist in a clean checkout. `bun run typecheck` is bare `tsc --noEmit`
with no build in front of it, so the helper would fail there. Explicit types
cost nothing and always typecheck.

## The locked-theme contract

`.kiro/steering/design.md` and `app/globals.css` (read-only, read in full) are
the only sources. Non-negotiable rules for every file in this spec:

- **Semantic Tailwind utilities only.** `bg-background`, `text-foreground`,
  `text-muted-foreground`, `bg-card`, `bg-muted`, `bg-primary`, `bg-accent`,
  `text-accent-foreground`, `border-border`, `ring-ring`, `text-destructive`.
  Token/opacity composites like `bg-foreground/20` or `ring-ring/50` are fine.
  **No raw hex, no `bg-[...]`, no arbitrary colour, anywhere in `.tsx`.**
- **Text on violet is `text-primary-foreground`** (near-black `#0A0A0A`). White
  on `#AA87FA` is ~2.8:1 and fails. The violet-on-lavender pair is
  `bg-accent text-accent-foreground` and is the only place violet is used as a
  text colour. `text-muted-foreground` is neutral grey, never violet.
- **No `dark:` variants.** The surface is decided by the host, not the visitor.
  No theme toggle, no `enableSystem`.
- **Radius from `--radius` only**: `rounded-lg` (10px) for buttons, inputs,
  cards, the dialog popup; `rounded-md` (6px) for chips; `rounded-sm` (4px) for
  focus rings on inline links. Never `rounded-[Npx]`.
- **Geist and Geist Mono only.** The base layer in `globals.css` already does
  the work: `html { @apply font-sans }` and
  `body { @apply bg-background text-foreground }`. `app/layout.tsx` only
  declares the two `next/font/google` faces and binds them to `--font-sans` /
  `--font-mono`, so no marketing file needs a font class on a container, and no
  marketing container needs to repeat `bg-background` unless it is overriding
  it. `font-mono` for figures. No serif, no new `next/font` import, no change to
  `app/layout.tsx`.
- **`font-heading` is safe to use.** `globals.css` maps
  `--font-heading: var(--font-sans)` precisely so `font-heading` call sites stay
  valid without introducing a display face. It is Geist, not a serif.
- **Every rendered numeral goes through `<Num>`.** The rule is **structural, not
  a list of sites**, because an enumeration cannot reach a numeral an executor
  writes into a blog post later. `components/marketing/num.tsx` is the one place
  the classes live:

  ```tsx
  // num.tsx — server. The only numeral styling in the spec.
  export function Num({ children }: { children: React.ReactNode }) {
    return <span className="font-mono tabular-nums">{children}</span>
  }
  ```

  It is re-exported from `components/marketing/prose/index.ts`, so a post writes
  `<Num>{jupiterCount}</Num>` inside a `P` and gets the same treatment as the
  landing page. Every numeral is in scope: the `XSTOCKS.length` counts, block
  5's derived summary line, the how-it-works step numerals, the counts
  `two-protocols-two-rate-bases.tsx` derives at render time, and anything a
  future post renders through `P`, `Strong`, or `Lead`. Two call sites style
  numerals without `<Num>` and both are deliberate: `post-date.tsx` (the classes
  go on the `<time>` element itself) and `what-we-compare.tsx` (the classes go
  on the `<td>`, so the column keeps its width when a real value replaces the
  em dash). Those three files are the complete list — see invariant 10.

  `tabular-nums` is not Tailwind's built-in here — `globals.css` redefines it as
  an `@utility` emitting `tabular-nums lining-nums slashed-zero` plus
  `font-feature-settings: "tnum", "zero"`, which is exactly the pairing
  `design.md` mandates. Use the utility; never hand-write
  `font-variant-numeric`.
- Flat and bordered, not elevated: 1px hairlines, shadows rare and shallow.
- **Spacing.** Layout rhythm is the 8px scale. With `--spacing: 0.25rem` the
  permitted steps are `p-2`/`4`/`6`/`8`, `gap-2`/`4`/`6`/`8`, `py-16`, `py-24`,
  `h-14`, `scroll-mt-16`. **One half-step, `py-1` (4px), is permitted, and only
  for a chip's vertical padding**, where a `text-xs` line plus 4px top and
  bottom produces a 24px box — back on the scale. Nothing else below 8px is
  used. `p-5` (20px), `gap-3` (12px), and `py-0.5` (2px) are not used; the
  earlier draft's component table contradicted this and has been corrected
  (`card.tsx` is `p-6`, the ticker grid is `gap-4`, `chip.tsx` is `px-2 py-1`).
  **Values inside `components/ui/button.tsx` and `components/waitlist-form.tsx`
  are read-only and out of scope for this rule** — `Button` ships `gap-1.5`
  (6px) and `px-2.5` (10px), and `WaitlistForm` uses `gap-3` (12px) and `px-3`,
  so the dialog's internal rhythm already contains 12px no matter what this spec
  does. Those are not defects to chase and not precedents to copy.
- **Type scale — exact classes, no "-ish".** The locked scale is
  60 / 36 / 30 / 20 / 18 / 16 / 14 / 12px, which maps one-to-one onto
  `text-6xl` / `text-4xl` / `text-3xl` / `text-xl` / `text-lg` / `text-base` /
  `text-sm` / `text-xs`. Note that `text-5xl` is 48px and is **off the scale**;
  it is not used. Assignments:

  | Element | Class | px |
  |---|---|---|
  | Landing `<h1>` | `text-4xl sm:text-6xl` | 36 → 60 |
  | Blog post / blog index `<h1>` | `text-3xl sm:text-4xl` | 30 → 36 |
  | `Section` `<h2>` | `text-3xl` | 30 |
  | `Dialog.Title` | `text-xl` | 20 |
  | Prose `H2` | `text-xl` | 20 |
  | Hero lead, `Lead` | `text-lg` | 18 |
  | Prose `P`, prose `H3` (`font-medium`) | `text-base` | 16 |
  | Default UI, table cells | `text-sm` | 14 |
  | Chips, captions | `text-xs` | 12 |

  Prose `H2` at 20px sits one step below the section `h2` at 30px, which is
  correct — a heading inside an article should not outrank the section heading
  above it. If a step between 20 and 30 is ever genuinely wanted, raise it
  rather than inventing 24px.

Enforcement — **one command, stated once here, referenced by "Invariants"
item 3 and by the Done_Gate.** It must print nothing:

```bash
# run from seeker/ — must print nothing
/usr/bin/grep -rnE "(#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?\b|[a-z](-|:)\[)" \
  --include='*.tsx' --include='*.ts' \
  'app/(marketing)' components/marketing content/blog \
  | /usr/bin/grep -v 'app/(marketing)/opengraph-image.tsx' \
  | /usr/bin/grep -v 'href="#'
```

Four things about that command are load-bearing, and each fixes a way the
previous draft's version failed:

1. **`/usr/bin/grep`, by absolute path.** In this workspace's shell `grep` is
   aliased to ripgrep (verified: `type grep` → "grep is an alias for rg"), and
   `rg` rejects `-E` alongside `--include` with `rg: error parsing flag -E`. A
   non-zero exit and an error on stderr reads identically to "no matches" to
   anyone skimming, so the gate would have passed vacuously. `/usr/bin/grep`
   exists and is BSD grep.
2. **`content/blog` is in scope.** This spec creates `content/blog/index.ts`
   plus two `.tsx` post modules, and those render in the browser — exactly the
   surface the invariant is about. Scoped to the two component directories
   alone, a post could carry `bg-[#AA87FA]` and pass every gate.
3. **The hex half is anchored.** `#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?\b` matches
   3- and 6-digit hex and nothing else, and the `href="#` filter drops in-page
   anchors. The previous `{3,8}` pattern would have false-positived on any
   anchor starting with three hex characters (`#faq`, `#fade`); the three
   current anchors escaped by luck, not by design.
4. **`[a-z](-|:)\[` for arbitrary values**, so it catches `bg-[…]`,
   `w-[…]`, `data-ending-style:[…]`, and `supports-[…]` without matching a bare
   `[` in TypeScript (array literals, index signatures, generics).

Both halves were run and confirmed before being written down: the hex pattern
matches `#AA87FA` and `#0A0A0A` and the `href="#` filter removes
`href="#how-it-works"` and `href="#faq"`; the bracket pattern, pointed at
`components/ui/` as a known-positive, returns `bg-[color-mix(…)]`,
`rounded-[min(…)]`, `text-[0.8rem]`, `has-data-[…]`, and `[&_svg]:…`.

That last result is worth stating: **the bracket half rejects every arbitrary
bracket, not only arbitrary colours** — arbitrary variants like `has-data-[…]`
and `[&_svg]:…` match too. That is intended. This design specifies none of them
in owned code, so the strict form has no false positives on its own tree, and a
future genuine need for one is a design decision to re-open here, not a reason
to loosen the pattern. `components/ui/` is outside the scope for exactly this
reason: it uses all of them legitimately.

`app/(marketing)/opengraph-image.tsx` is excluded **in the command itself**
because it deliberately contains literal hex (Satori cannot resolve `oklch()`
custom properties — see "Brand assets"). `public/brand/*.svg` also contains
literal hex but is never matched, because the command only reaches `.ts`/`.tsx`
under those three directories. Those are the only two exceptions, and neither is
a reason to weaken the grep.

The grep is **scoped to those three directories on purpose**, not run repo-wide.
`components/ui/button.tsx` legitimately contains
`rounded-[min(var(--radius-md),10px)]` and
`hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)]` — an
app-agent file, read-only here. A repo-wide grep would fail on someone else's
code and tell us nothing about ours.

## Component sourcing

`components/ui/` currently holds **only** `button.tsx` (verified). It belongs to
the app agent and **must not be added to** — no shadcn CLI runs, no new
primitives, no edits. Consequences, and the chosen composition:

| Need | Built as |
|---|---|
| Button | `@/components/ui/button` as-is. It is a Base UI `Button` with `cva` variants `default`/`outline`/`secondary`/`ghost`/`destructive`/`link` and sizes `xs`/`sm`/`default`/`lg`/`icon*`. Read it; don't restyle it. |
| Card | `components/marketing/card.tsx` — `div` with `rounded-lg border border-border bg-card p-6`. Plain semantic HTML. |
| Chip / badge | `components/marketing/chip.tsx` — `span` with `cva`: `accent` (`bg-accent text-accent-foreground`) and `muted` (`bg-muted text-muted-foreground`), both `rounded-md px-2 py-1 text-xs font-medium`. |
| Table | native `<table>/<caption>/<thead>/<tbody>/<th scope>/<td>` with token classes. No data-table primitive. |
| Dialog | `@base-ui/react/dialog`, imported directly into `components/marketing/`. **No hand-rolled focus trap, no manual `keydown` listener, no manual scroll lock, no `createPortal` by hand.** Backs both the waitlist popup and the mobile nav. |
| Icons | `@tabler/icons-react`, named imports only. |
| Class merge / variants | `cn` from `@/lib/utils`, `cva` from `class-variance-authority`. Both are in `.prettierrc`'s `tailwindFunctions`, so Prettier sorts their class strings. |

`components/marketing/*` is feature code, matching `design.md`'s "feature
components go in `components/<feature>/`".

**One thing the Button primitive will not do, and the design accepts it.**
Verified sizes: `default` is `h-8`, `lg` is `h-9`. The hero CTA is therefore
4px taller than the nav CTA and nothing more — this scale has no "big marketing
button". Do **not** reach for `h-12`-plus-custom-padding or an arbitrary class
to make the hero CTA feel bigger; that is a restyle of someone else's primitive
and, in the arbitrary-value case, a locked-theme violation. The hero gets
presence from type scale, whitespace, and `py-24` rhythm, not button height. If
a larger button is genuinely wanted it is a new `size` variant in
`components/ui/button.tsx`, which is a request to the app agent.

## The landing page: 7 blocks, in order

`app/(marketing)/layout.tsx` renders blocks **1 (header)** and **7 (footer)**,
so `/blog` and `/blog/<slug>` get the same chrome. `app/(marketing)/page.tsx`
renders blocks **2–6**, in this order and nothing else.

1. **Header / nav** — `components/marketing/site-header.tsx`, in the layout.
   The `<header>` is
   `sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur`,
   and its inner bar is **`mx-auto flex h-14 w-full max-w-6xl items-center
   justify-between px-4 sm:px-6`**. The `h-14` is pinned here, not left to
   padding: 56px is on the 8px scale, the 1px `border-b` makes the sticky
   element **57px**, and `scroll-mt-16` (64px) on `Section` clears it with 7px
   to spare. Specifying the bar by `py-*` instead would make the total depend on
   the tallest child — at `py-4` around an `h-8` button the bar is 65px and
   every anchored heading lands 1px under the blur. The 56/57/64 trio is the
   checkable pair of numbers.
   Left: `<Link href="/">` with `<CantleLogo />` plus a `<span>Cantle</span>`
   wordmark. Centre (`hidden sm:flex`): in-page anchors `#how-it-works`,
   `#what-we-compare`, `#supported-xstocks`, and a `/blog` link. Right:
   `<WaitlistDialog trigger="nav" />` — always visible, at every width; this is
   the navbar button the user asked for — and, `sm:hidden`, `<MobileNav />`.
   The sticky bar stays one row at 375px: logo + CTA + hamburger.
2. **Hero** — `hero.tsx`. Eyebrow `<Chip variant="accent">Solana ·
   xStocks</Chip>`; one `<h1>`: "Borrow USDC against your xStocks without
   selling."; a lead paragraph naming the comparison angle ("live borrow terms
   on Kamino and Jupiter Lend, side by side — then the transaction is built on
   the protocol you picked"); primary CTA
   `<WaitlistDialog trigger="hero" size="lg" />`;
   a secondary `TextLink` to `#what-we-compare`; and a derived stat line —
   `{XSTOCKS.length} xStocks at launch` with the numeral in
   `font-mono tabular-nums`. One honest sentence, not a section: "Cantle is a
   comparison layer. It never moves or refinances a position for you."
3. **How it works** — `how-it-works.tsx`, `id="how-it-works"`. An `<ol>` of
   three steps in a 1/3-column grid: *Connect a wallet* (`IconWallet`),
   *Compare live terms* (`IconScale`), *Borrow on the protocol you picked*
   (`IconArrowRight`). Step numerals `font-mono tabular-nums`. No timing or
   fee claims.
4. **What we compare** — `what-we-compare.tsx`, `id="what-we-compare"`. The
   four comparison axes from `product.md`, as a `<table>`: rows *Max LTV*,
   *Borrow APY*, *Liquidation threshold*, *Available liquidity*; columns
   *Kamino* and *Jupiter Lend*. **Every cell is an empty state.** The component
   takes no numeric props at all — there is structurally nothing to fill with a
   fake value. Each cell is exactly
   `<span aria-hidden>—</span><span className="sr-only">Live at launch</span>`
   inside a `font-mono tabular-nums text-muted-foreground` cell: the em dash is
   `aria-hidden` so a screen reader announces "Live at launch" **once**, not
   "em dash, live at launch". The `<caption>` reads "Live terms appear here at launch.
   Nothing on this page is estimated." Below the table, two sentences of honest
   prose on rate basis: Jupiter quotes a nominal rate in basis points, Kamino
   quotes an APY, and Cantle converts before it compares. **No percentages, no
   ratios, no example figures.**
5. **Supported xStocks** — `supported-xstocks.tsx`, `id="supported-xstocks"`.
   Derived **entirely** from `@/lib/jupiter/xstocks`: iterate
   `XSTOCK_CATEGORIES` for group order and labels, filter `XSTOCKS` by
   `category`, and tag with `isKaminoOnly(x)`. No local ticker array, no local
   category list, no second "Kamino only" list — that is the explicit rule in
   `product.md`. Each card: `next/image` of `x.logo` at 32×32 with `alt=""`
   plus `aria-hidden` (the symbol text next to it already names it, so an alt
   would double-read), `x.symbol` in `font-mono`, `x.name` in
   `truncate text-muted-foreground`, and `<Chip variant="accent">Kamino
   only</Chip>` when `isKaminoOnly`. A derived summary line above the grid
   counts the total and the Kamino-only subset from the registry, **both
   wrapped in `<Num>`** — e.g. "`<Num>{XSTOCKS.length}</Num>` xStocks at launch,
   `<Num>{kaminoOnlyCount}</Num>` on Kamino only."
6. **Waitlist band** — `waitlist-band.tsx`. A closing CTA on `bg-card`:
   heading, one line of copy, `<WaitlistDialog trigger="closing_band" />`. No
   inline form — the form lives only inside the dialog.
7. **Footer** — `site-footer.tsx`, rendered by the layout. Logo + wordmark, a
   one-line tagline, the three section anchors (`#how-it-works`,
   `#what-we-compare`, `#supported-xstocks`) and a `/blog` link, the line
   "Cantle compares borrow terms. It is not investment advice.", and `© Cantle`
   with **no year** (see the prerender note above). The footer repeating the
   anchors is deliberate: it is the one navigation list that is never hidden at
   any width. It renders **no** waitlist trigger — `"footer"` is not a trigger
   value anywhere in this design.

### `section.tsx` — the shared shell

The two ids in play are the anchor target and the heading id, and the second is
**derived from the first**, not passed separately (`useId` is unavailable: this
is a server component, and a generated id could not be written into a nav
`href` anyway).

```tsx
interface SectionProps {
  /** Anchor target, and the stem of the heading id. Must match the nav link. */
  id: string
  /** Rendered as <h2 id={`${id}-title`}>. */
  heading: string
  /** Optional accent chip above the heading. */
  eyebrow?: string
  children: React.ReactNode
}
```

rendering exactly:

```tsx
<section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-16 py-16 sm:py-24">
  <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
    {eyebrow ? <Chip variant="accent">{eyebrow}</Chip> : null}
    <h2 id={`${id}-title`} className="text-3xl">{heading}</h2>
    {children}
  </div>
</section>
```

**`scroll-mt-16` is on the `<section>`, and the value is fixed here so it is
not re-derived per section.** 64px, on the 8px scale, clears the sticky header,
whose height is pinned in block 1: a `h-14` inner bar (56px) plus its 1px
`border-b` = 57px, leaving 7px of air. Without it every nav anchor lands its
heading underneath the backdrop-blurred bar. `scroll-mt-*` is a spacing
utility, not an arbitrary value, so the grep is unaffected.

### The remaining primitives: signatures, not descriptions

Every shared component in `components/marketing/` has a stated prop type, so
nothing is left to an Executor's reading of a class list.

```tsx
// card.tsx — bordered surface. rounded-lg border border-border bg-card p-6
interface CardProps { children: React.ReactNode; className?: string }

// chip.tsx — cva. accent: bg-accent text-accent-foreground
//                 muted:  bg-muted  text-muted-foreground
//            both: rounded-md px-2 py-1 text-xs font-medium
interface ChipProps { variant?: "accent" | "muted"; children: React.ReactNode }

// text-link.tsx — a TRANSPARENT next/link wrapper. See the two rules below.
type TextLinkProps = React.ComponentProps<typeof Link>

// num.tsx — the only numeral wrapper. font-mono tabular-nums.
interface NumProps { children: React.ReactNode }

// cantle-logo.tsx — inline SVG, currentColor + fill-primary. aria-hidden
// unless `title` is passed, in which case it renders <title> and role="img".
interface CantleLogoProps { className?: string; title?: string }

// post-card.tsx — one row of the blog index.
interface PostCardProps { meta: BlogPostMeta }

// post-date.tsx — <time dateTime={iso}> with font-mono tabular-nums.
interface PostDateProps { iso: string }

// prose/* leaves: Prose, Lead, H2, H3, P, Strong, List, ListItem,
// InlineCode, CodeBlock, Callout
interface ProseLeafProps { children: React.ReactNode }
```

**`TextLink` is `next/link`, resolved — not "`<Link>`/`<a>`" — and it is
transparent.** It always renders `next/link`, because every link it is used for
is an in-app path or a `#anchor`:

```tsx
// components/marketing/text-link.tsx
import Link from "next/link"
import { cn } from "@/lib/utils"

type TextLinkProps = React.ComponentProps<typeof Link>

export function TextLink({ className, ...props }: TextLinkProps) {
  return (
    <Link
      {...props}
      className={cn(
        "rounded-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
    />
  )
}
```

**The `...props` spread is not cosmetic, and neither is destructuring
`className` out before it.** `className` is pulled out first so an incoming
`className` is *merged* through `cn` instead of clobbering the focus-ring
contract; everything else — including `onClick` and, under React 19, `ref` —
rides through to the DOM element. The previous draft specified
`{ href, children, className }` with no spread, which silently dropped every
prop a caller or a library passed in. That defect is what broke the mobile nav
(see "Mobile nav"), and it is why the general rule below exists.

**General rule, applying to every composed component in this spec:** *any
component passed to a Base UI `render` prop, or given an event handler by a
caller, must spread its remaining props and forward `ref` onto the DOM element
it renders.* Base UI's `render` path ends in
`React.cloneElement(render, mergedProps)`
(`internals/useRenderElement.mjs:141`, verified), so the element in `render`
receives `onClick`, `ref`, `role`, `tabIndex`, and the keyboard handlers **as
props on that component**. A component that does not forward them typechecks,
lints, and builds while doing nothing — the Done_Gate cannot catch it.
`components/ui/button.tsx` is the correct precedent: it renders
`<ButtonPrimitive data-slot="button" className={…} {...props} />`, which is
exactly why `render={<Button … />}` composes.

The rule that keeps `TextLink` single-path: **external and cross-host links do
not go through `TextLink`.** They use a plain `<a … rel="noreferrer">` written
at the call site, which is also what keeps
`@next/next/no-html-link-for-pages` quiet — that rule only fires on an `<a>`
whose href resolves to a page in the app. There are no such links at present
(see "No app-host link in the footer"), so `TextLink` has a single code path
today and a documented escape hatch for later.

## Waitlist dialog

`components/marketing/waitlist-dialog.tsx`, `"use client"`. One component, four
call sites, no duplication.

| Call site | `trigger` | `size` |
|---|---|---|
| `site-header.tsx` | `"nav"` | default |
| `hero.tsx` | `"hero"` | `"lg"` |
| `waitlist-band.tsx` | `"closing_band"` | default |
| `blog/[slug]/page.tsx` | `"blog_post"` | default |

`site-footer.tsx` renders no trigger, which is why the union has no `"footer"`
member: the landing page's closing band and the foot of a blog post are
different places and must be distinguishable in PostHog, since the trigger is
the only property the event carries.

**`waitlist-band.tsx` *is* the footer-area CTA, and the footer's omission is a
decision rather than a gap.** The band sits directly above the footer as the
last thing on the landing page, so a visitor who scrolls to the bottom meets a
waitlist button either way; adding a second one inside the chrome eight pixels
below it would compete with itself for the same scroll position and split one
intent across two trigger values. The user's stated requirement was that the
button be in the navbar, which block 1 satisfies at every width.

```
// Imported, not redeclared: the union lives in the event catalog so the prop
// and the event property cannot drift. See "Analytics".
import type { WaitlistTrigger } from "@/lib/analytics/events"

interface WaitlistDialogProps {
  trigger: WaitlistTrigger          // analytics only — never changes behaviour
  label?: string                    // default "Join the waitlist"
  variant?: "default" | "outline"   // default "default"
  size?: "default" | "lg"           // default "default"; only the hero passes "lg"
}
```

Structure, using the Base UI parts verified in
`node_modules/@base-ui/react/dialog/index.parts.d.ts`:

```
// onOpenChange is (open, eventDetails) => void; the second arg is unused here.
<Dialog.Root onOpenChange={(open) => { if (open) capture("waitlist_dialog_opened", { trigger }) }}>
  <Dialog.Trigger render={<Button variant={variant} size={size}>{label}</Button>} />
  <Dialog.Portal>
    <Dialog.Backdrop className="fixed inset-0 bg-foreground/20" />
    <Dialog.Viewport className="fixed inset-0 flex items-start justify-center overflow-y-auto p-4 sm:items-center">
      <Dialog.Popup className="w-full max-w-sm rounded-lg border border-border bg-popover p-6">
        <Dialog.Title className="font-heading text-xl">Join the Cantle waitlist</Dialog.Title>
        {/* One sentence on what joining gets them. Copy is the executor's call here. */}
        <Dialog.Description className="text-sm text-muted-foreground">…</Dialog.Description>
        <WaitlistForm />
        <Dialog.Close render={<Button variant="outline" size="sm">Close</Button>} />
      </Dialog.Popup>
    </Dialog.Viewport>
  </Dialog.Portal>
</Dialog.Root>
```

That nesting is verified against the installed 1.8.0 **source**, not just the
part names:

- `dialog/index.parts.d.ts` exports `Root`, `Trigger`, `Portal`, `Backdrop`,
  `Viewport`, `Popup`, `Title`, `Description`, `Close`, plus
  `createHandle`/`Handle`.
- `DialogViewport.mjs` calls `useDialogPortalContext()` and
  `useDialogRootContext()`, renders a `<div role="presentation">` that is
  `hidden` until mounted and `pointer-events: none` while closed, and registers
  itself as the store's `viewportElement`. So Viewport **must** sit inside
  Portal, and it is purely a positioning container.
- `DialogPopup.mjs` also calls `useDialogPortalContext()`, so Popup must be
  inside Portal too — but it does **not** read `viewportElement`, so Viewport is
  optional and nesting Popup inside it is valid either way.
- `DialogBackdrop` is a Portal child as well, hence `Portal → Backdrop +
  Viewport → Popup`.

Nothing structural is left to confirm in the browser. The one remaining
implementation check is visual: that the popup looks right at 375px and on a
short viewport.

Decisions behind that shape:

- **`modal` is left at its default `true`.** `DialogRoot.d.ts` documents the
  default as `true` and defines it as "user interaction is limited to just the
  dialog: focus is trapped, document page scroll is locked, and pointer
  interactions on outside elements are disabled" — the entire inert-backdrop +
  focus-trap requirement, from the library, with no hand-rolled code. The
  `'trap-focus'` third option is explicitly not used; it leaves page scroll
  unlocked.
- **`Dialog.Viewport` does the positioning, and the scroll has to be asked
  for.** The popup is `w-full max-w-sm` with the viewport supplying `p-4`
  gutters. The library gives `Dialog.Popup` no positioning CSS of its own (it
  renders a bare `<div>`), which is exactly why Viewport exists and why the
  centring classes belong there — and it avoids `w-[calc(100%-2rem)]`-style
  arbitrary values.

  **Viewport supplies no `overflow` and no `max-height` of its own.** Verified
  in `dialog/viewport/DialogViewport.mjs`: the only props it contributes are
  `role: "presentation"`, `hidden: !mounted`, and
  `style: { pointerEvents: !open ? "none" : undefined }`. Its own d.ts says
  Viewport is "a positioning container for the dialog popup that **can be** made
  scrollable" — an invitation, not a default. The previous draft claimed a
  "scrollable container for free", which was wrong, and the consequence is live:
  the waitlist popup is title + description + label + input + submit + status
  region + Close inside `p-6`, so on a short viewport
  `flex items-center justify-center` alone would centre it and overflow **both**
  edges with the top unreachable.

  The fix is in the class list above: **`items-start … overflow-y-auto` with
  `sm:items-center`.** The scroll lives on the Viewport, where the library
  expects it; below `sm` the popup is top-aligned so a tall form grows downward
  into scrollable space instead of off both ends; at and above `sm` it centres,
  where there is room. The mobile nav uses the same `overflow-y-auto` for the
  same reason, minus `sm:items-center` — it is a top sheet by design.
- **`render={<Button … />}`** composes the trigger with the owned Button
  primitive instead of restyling. Verified in `internals/types.d.ts`:
  `BaseUIComponentProps.render` is
  `React.ReactElement | ComponentRenderFn<…> | undefined`, so an element is
  accepted directly; and `NativeButtonProps.nativeButton` documents
  `@default true`, "Set to `false` if the rendered element is not a button".
  `components/ui/button.tsx` renders `@base-ui/react/button`'s `Button`, which
  is a native `<button>`, so the composition is a real button and
  `nativeButton={false}` is not needed. It also satisfies the forwarding rule
  under "The remaining primitives" — it ends in
  `<ButtonPrimitive data-slot="button" className={…} {...props} />`, so the
  `onClick` and `ref` Base UI clones onto it actually land on the `<button>`.
  **That is the only reason `render={<Button … />}` works at all**, and it is
  not a property every component has; the mobile nav's original construct failed
  precisely because `TextLink` did not have it.
- **`Dialog.Close` is inside `Dialog.Popup`**, which `DialogRoot.d.ts` requires
  verbatim: "When `modal` is `true` or `'trap-focus'`, render `<Dialog.Close>`
  inside `<Dialog.Popup>` so touch screen readers can escape the popup." It is
  placed *after* `WaitlistForm`, so the tab order inside the popup is email
  input → the form's submit → Close.
- **Four independent `Dialog.Root`s, not one shared handle.** Base UI offers
  `Dialog.createHandle()` plus `handle`/`triggerId` for driving one dialog from
  several external triggers. Not used: each `WaitlistDialog` instance owning its
  own uncontrolled `Root` is what makes `finalFocus` return focus to the right
  trigger with zero refs and zero shared state, and it keeps the component a
  drop-in with no module-level singleton. Only three ever mount at once —
  `site-header` + `hero` + `waitlist-band` on `/`, `site-header` +
  `blog/[slug]` on a post — because the closing band and the post CTA are on
  different routes.
- **No entry/exit animation.** `tw-animate-css` is available but an animated
  popup needs `keepMounted` + transition-status classes for no user-visible
  gain here. Skipping it also sidesteps `prefers-reduced-motion` entirely.

A11y contract, and where each piece comes from:

| Requirement | Mechanism |
|---|---|
| `aria-labelledby` points at the visible heading | `DialogPopup.mjs` sets `'aria-labelledby': titleElementId` from the store, which `Dialog.Title` populates. The title is visible, not `sr-only`. |
| `aria-describedby` | same mechanism, `descriptionElementId` from `Dialog.Description`. |
| Focus moves in on open | `Dialog.Popup`'s default `initialFocus`: `DialogPopup.mjs` substitutes `createDefaultInitialFocus(popupRef)` when the prop is `undefined`. Documented as first tabbable element — the email input — "except when the dialog is opened by touch — then the popup itself is focused to avoid opening the virtual keyboard." Left at the default deliberately. |
| Focus returns on close | default `finalFocus` → "trigger or previously focused element", passed to `FloatingFocusManager` as `returnFocus`. Correct for all four triggers with no extra refs. |
| Escape closes | built in; `escapeKey` is one of the documented `onOpenChange` reasons alongside `outsidePress`, `closePress`, `triggerPress`, `focusOut`, `imperativeAction`, `none`. |
| Focus trap + inert backdrop + scroll lock | `modal: true` → `FloatingFocusManager` with `modal: modal !== false` and `restoreFocus: "popup"`. |
| Visible focus | `Button`'s `focus-visible:ring-3 focus-visible:ring-ring/50`; `--ring` is `primary`, which is exactly why the extraction's invisible ring was overridden. |
| Labelled input, `aria-invalid`, `aria-live` status, `aria-busy` pending button | already inside `WaitlistForm`. Not reimplemented. |

**`WaitlistForm` is imported, never touched.** It is
`components/waitlist-form.tsx`, app-agent-owned and read-only here. Verified by
reading it: it validates with `waitlistRequestSchema` before any network call,
posts JSON to `WAITLIST_API_PATH` with `analyticsHeaders()`, reads the reason
off the status code (200 / 400 / else), carries `aria-busy` on both the form and
the submit button, a visible `<label>`, `aria-invalid` on the input, an
always-rendered `role="status" aria-live="polite"` paragraph wired through
`aria-describedby`, and a `hidden` + `tabIndex={-1}` honeypot. It styles itself
entirely from semantic tokens, so it renders correctly on the light surface with
no variant prop. The dialog adds no validation, no second fetch, and no error
handling of its own.

**Accepted cosmetic duplication.** The form's own submit button already reads
"Join the waitlist", and so does the dialog trigger. Inside the popup that
means the heading says "Join the Cantle waitlist" and the submit says "Join the
waitlist" — which is unambiguous, because the submit sits directly under a
labelled email field. Do **not** "fix" this by forking the form or passing it a
label prop. The trigger keeps "Join the waitlist" because that is the navbar CTA
the user asked for.

One accepted consequence: `WaitlistForm` has no `onSuccess` callback, so the
dialog cannot auto-close on success. It stays open showing the form's own
"You're on the list." in the status region, with the Close button available.
Forking the form to add a callback is not an option. Asking for the prop is a
non-blocking request to the app agent (see "Requests for the app agent").

## Blog

File-based, TSX, no MDX (no dependency available — see "No new dependencies").
Each post is a module that exports typed meta plus a default component built
from the prose primitives. That buys full type checking on post metadata and
lets a post import the ticker registry to derive a count rather than typing a
number.

### `content/blog/index.ts`

```
export interface BlogPostMeta {
  slug: string          // kebab-case, matches the filename; the URL segment
  title: string
  description: string   // also the meta description and the index blurb
  date: string          // ISO calendar date, "YYYY-MM-DD", UTC. No time, no Date object.
}

export interface BlogPost {
  meta: BlogPostMeta
  Component: () => ReactNode
}

export const BLOG_POSTS: readonly BlogPost[]   // sorted newest first at module scope
export function postBySlug(slug: string): BlogPost | undefined
export function formatPostDate(iso: string): string
```

- `BLOG_POSTS` is built from static imports (`import Post, { meta } from
  "./borrow-against-an-xstock"`) and sorted **once at module scope** by
  `b.meta.date.localeCompare(a.meta.date)`. Lexicographic compare is exact for
  `YYYY-MM-DD`, needs no `Date` parsing, and is stable across runtimes.
- **There is no `readingMinutes` field.** A TSX post has no measurable word
  count without walking the React tree, so the only way to ship one is a
  hand-typed estimate — a number on screen that nothing can verify, sitting next
  to a hard "no invented numbers" rule. It is dropped rather than fudged: the
  index and the post header show title, description, and date. If a reading
  estimate is wanted later it needs a real source (plain-text post bodies, or a
  build step that counts), which is a different design.
- `postBySlug` is a `find` over `BLOG_POSTS`. Exact, case-sensitive match.
- `formatPostDate` is **deliberately not locale-based**. No
  `toLocaleDateString`, no `Intl.DateTimeFormat` — both depend on the ICU data
  in the running Node/browser build and are a classic server/client hydration
  mismatch. It splits the ISO string on `-`, indexes a literal
  `["Jan", …, "Dec"]` array, and returns **`"07 Oct 2026"`** — the day stays
  **zero-padded, exactly as it arrives in the ISO string**. Pure, synchronous,
  timezone-free, identical everywhere.

  The padding is the point, not a slip. `PostDate` carries
  `font-mono tabular-nums` so dates line up down the blog index's column, and
  `tabular-nums` equalises *figure* widths — it cannot equalise a one-digit day
  against a two-digit one. `"7 Oct 2026"` and `"17 Oct 2026"` are different
  widths however the figures are set, so an unpadded day defeats the only reason
  those classes are there. Padding also means the formatter never has to strip a
  leading zero, which is one less branch. The registry test pins
  `formatPostDate("2026-10-07") === "07 Oct 2026"`.

### Routes

`app/(marketing)/blog/page.tsx` — server component, static `metadata`
(`title: "Blog"` → "Blog · Cantle" via the layout template). Renders an
`<h1 className="text-3xl sm:text-4xl">`
and `BLOG_POSTS.map` into `PostCard`s: title as a `<Link>` to
`/blog/${meta.slug}`, description, and `<PostDate>` (the date is the only
numeral, so it carries `font-mono tabular-nums`). Newest first, straight from
the pre-sorted array.

`app/(marketing)/blog/[slug]/page.tsx`:

```
export function generateStaticParams() {
  return BLOG_POSTS.map((post) => ({ slug: post.meta.slug }))
}

// dynamicParams is deliberately NOT set — see "Why dynamicParams stays at its
// default" below. The default is true.

export async function generateMetadata(
  { params }: { params: Promise<{ slug: string }> }
): Promise<Metadata> { … }

export default async function BlogPostPage(
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params
  const post = postBySlug(slug)
  if (!post) notFound()
  …
}
```

- `params` is awaited — verified Promise-shaped in the 16.3.4 `page.md` doc.
- `notFound()` from `next/navigation` is the **only** 404 mechanism, in dev and
  in production alike. Its `never` return type also narrows `post` for the rest
  of the function with no non-null assertion. It is called in the render path,
  not inside a `try`/`catch` and not in an un-awaited promise — both failure
  modes the Next 16 `not-found.md` doc calls out.
- `generateMetadata` must never throw: on an unknown slug it returns
  **`{ title: "Post not found", alternates: { canonical: null } }`** and lets
  the page produce the 404. The explicit `canonical: null` is not decoration —
  `generateMetadata` still runs for an unknown slug, and `alternates` is
  replaced per segment, so returning only a `title` leaves `alternates`
  untouched and the 404 response emits
  `<link rel="canonical" href="https://cantlefinance.xyz/">` beside Next's
  injected `noindex`. The `noindex` makes that harmless in practice, but a 404
  claiming the landing page as its canonical is precisely the drift the
  per-page-canonical rule exists to stop, and suppressing it costs one key.
- The page renders `<BlogPostView slug={slug} />` (the client beacon), an
  `<article>` header with `<h1 className="text-3xl sm:text-4xl">{meta.title}</h1>`
  and `<PostDate>`, then `<post.Component />` inside `<Prose>`, then a "Back to
  blog" `TextLink` and a `<WaitlistDialog trigger="blog_post" />`.
- No `<Suspense>` boundary and no streaming: the data is a module-scope array,
  so the known routes prerender and the 404 is a real `404` status, not a soft
  one. **That rests on a documented caveat, quoted rather than assumed.**
  `03-file-conventions/not-found.md` states: *"Next.js will return a `200` HTTP
  status code for streamed responses, and `404` for non-streamed responses."*
  Nothing in the group streams — no `<Suspense>`, no async data, no
  `loading.tsx` — so the non-streamed branch applies and the status is `404`.
  **Fallback if it isn't:** should the production build return `200` for an
  unknown slug, that is the documented streamed-response behaviour and not a
  defect to chase. Record it in the handoff and leave the branded 404 UI in
  place; do not add a route handler, a middleware rewrite, or a
  `(marketing)/error.tsx` to force the status.

#### Why `dynamicParams` stays at its default

The earlier draft set `dynamicParams = false` **and** promised a branded 404
from `blog/[slug]/not-found.tsx`. Those two are mutually exclusive, and the
flag wins: `02-route-segment-config/dynamicParams.md` says "`false`: Dynamic
route segments not included in `generateStaticParams` will return a 404", and
that 404 is decided at the routing level, so the page function never runs and
`notFound()` never fires. Worse, `not-found.md` is explicit that `not-found.js`
"is used to render UI when the `notFound` function is **thrown within a route
segment**" — so the branded post-404 would have existed only in `next dev`, and
production would have served Next's default 404, which the same doc warns
"follows the operating system's color scheme via `prefers-color-scheme` and does
not read an app-level theme". A dark 404 on a host this design forces light.

Resolution: **drop the flag.** With `dynamicParams` at its default `true`, an
unknown slug reaches the page function, `postBySlug` returns `undefined`,
`notFound()` throws, and the nearest ancestor boundary —
`app/(marketing)/not-found.tsx` — renders inside the marketing layout, light,
with a real `404` status. Same behaviour in dev and in production, entirely
inside owned files.

What that costs: an unknown slug is rendered on demand rather than rejected at
the routing level. The work is a `find` over a two-element module-scope array
and an immediate throw, so it is negligible, and Next caches the 404 response.
The two real slugs are still prerendered from `generateStaticParams`, which is
what the build check asserts.

`blog/[slug]/not-found.tsx` is therefore **not created.** One boundary at the
group level serves both the unknown-slug case and any other `notFound()` thrown
in the group, and a second boundary would only duplicate copy.

#### `app/(marketing)/not-found.tsx`

The group's single 404 UI, and an owned, additive file. Because it sits inside
`(marketing)/` it inherits the layout — header, footer, light tokens, Geist — so
it needs no theme handling of its own. Content: an `<h1>` ("That page doesn't
exist."), one line of copy, and two `TextLink`s, to `/` and to `/blog`, so the
copy works whether the visitor mistyped a post slug or anything else in the
group. Next injects `<meta name="robots" content="noindex">` for 404s, so no
metadata export is needed.

**What it does not cover:** a URL matching no route at all (say
`cantlefinance.xyz/pricing`). Per `not-found.md`, "the root `app/not-found.js`
… handle[s] any unmatched URLs for your whole application" — the *root* file,
which is outside `app/(marketing)/**` and so outside this spec's ownership.
Until the app agent adds it (request 5), an unmatched marketing URL gets Next's
default 404 with its `prefers-color-scheme` behaviour. That is stated, not
hidden, and it is not worked around by editing a file this spec does not own.

### Prose primitives

`components/marketing/prose/` exports small server components, re-exported
through `index.ts` so a post writes
`import { Prose, H2, P, List, ListItem, Callout, InlineCode, CodeBlock, Num }
from "@/components/marketing/prose"`.

**`index.ts` also re-exports `Num` from `components/marketing/num.tsx`**, so a
post has one import for everything it needs and never has a reason to hand-write
`font-mono tabular-nums` — or to forget it. That is the barrel's only job beyond
the prose leaves themselves.

There is no `@tailwindcss/typography` in the dependency tree (verified), so
nothing styles raw HTML — which is the point: a `P` component carries
`text-base leading-relaxed text-foreground`, `H2` carries
`scroll-mt-16 text-xl font-medium` (20px, on the locked scale, and the same
`scroll-mt-16` as `Section` so a future in-post anchor clears the sticky
header), `H3` carries `text-base font-medium` (16px),
`Prose` is a `flex flex-col gap-6` article
container whose line length comes from `max-w-2xl` (a scale value — **not** a
`ch`-based arbitrary class, which the locked-theme grep would reject), `Callout`
is `rounded-lg bg-accent p-4 text-sm text-accent-foreground`, `CodeBlock` is
`overflow-x-auto rounded-lg bg-muted p-4 font-mono text-sm` (its own horizontal
scroll, so a long line can never widen the page). No syntax highlighting — that
would need a dependency.

### The two posts

Both are grounded in `product.md`, `protocols.md`, and `solana-tx-rules.md`.
**Neither contains a specific APY, LTV, or liquidation-threshold figure.** The
only numbers either may render are counts derived from `XSTOCKS`, wrapped in
`<Num>`.

**`meta` is pinned here, not left to the executor.** `date` is the one field
nothing in the repo can derive, on a site whose hardest rule is that numbers are
not invented, and `description` is indexed SEO surface — it becomes the post's
`metadata.description` and its blurb on the index. Both posts' exact meta:

```ts
// content/blog/borrow-against-an-xstock.tsx
export const meta: BlogPostMeta = {
  slug: "borrow-against-an-xstock",
  title: "What borrowing against an xStock actually involves",
  description:
    "Tokenized stocks can back a USDC loan without being sold. Here is what the collateral, the four terms that decide the deal, and the liquidation risk actually mean.",
  date: "2026-10-07",
}

// content/blog/two-protocols-two-rate-bases.tsx
export const meta: BlogPostMeta = {
  slug: "two-protocols-two-rate-bases",
  title: "Two protocols quote borrow rates two different ways",
  description:
    "Jupiter Lend quotes a nominal rate in basis points and Kamino quotes an APY. Putting the raw numbers side by side compares two different quantities, so Cantle converts first.",
  date: "2026-10-08",
}
```

The two dates differ by one day deliberately: `BLOG_POSTS` is sorted
newest-first at module scope, and the registry test asserts strict
newest-first ordering, which only means something if no two dates tie.

**`borrow-against-an-xstock.tsx`** — *"What borrowing against an xStock actually
involves"*. What an xStock is (Backed Finance issuance, Token-2022 mints, 8
decimals — facts from the registry, not marketing claims); what a
collateralised borrow is and that the collateral stays yours while the loan is
open; the four terms that decide whether the deal is any good, mapped to the
comparison table on the landing page; liquidation stated plainly as the risk,
not buried; and what Cantle does — compare, then build the transaction on the
protocol **the user picked**, never move a position between protocols. Closing
`Callout`: Cantle compares borrow terms and is not investment advice.

**`two-protocols-two-rate-bases.tsx`** — *"Two protocols quote borrow rates two
different ways"*. Jupiter Lend's vault `borrowRate` is a nominal rate in basis
points; Kamino's `borrowApy` is already an APY; putting the raw values in
adjacent columns compares two different quantities. Shows the one-line
conversion Cantle applies, `Math.expm1(bps / 10_000)`, in a `CodeBlock`, and why
normalising before display is a correctness rule rather than a presentation
choice. Then availability: it **derives** the Jupiter-listed and Kamino-only
counts from `XSTOCKS` with `isKaminoOnly` at render time rather than typing
"4 of 10", so the prose can never drift from the registry. **Both counts render
as `<Num>{…}</Num>` inside the prose `P`**, because `P` is
`text-base leading-relaxed text-foreground` — sans with proportional figures —
and the numerals rule is structural, not confined to the landing page.

## Brand assets

**Inline, token-driven logo.** `components/marketing/cantle-logo.tsx` is a
server component rendering a 24×24 `viewBox="0 0 24 24"` SVG. A *cantle* is the
raised back of a saddle and, in geometry, a segment cut from a circle — so the
mark is a hairline ring with one filled segment. The ring path uses
`fill="currentColor"` and inherits from the surrounding text colour; the segment
path carries `className="fill-primary"`. Both are semantic: `currentColor` plus
a Tailwind `fill-*` token, **no hex in the component**. Props: `className` only
(default `size-6`). It is `aria-hidden` by default because every call site pairs
it with a visible "Cantle" wordmark in text; a `title` prop is available for a
standalone use, and there is none at present.

**The geometry is a decision, and it is the one thing here that is a taste call
rather than a derivable fact.** Verified there is nothing to match: `public/`
holds only `logos/` and a `.gitkeep`, `public/brand/` does not exist, and
`app/favicon.ico` is the sole brand file in the repo. No steering doc specifies
a mark. So the ring-plus-segment mark above is **locked for implementation** —
build it, don't re-deliberate it mid-task — and it is replaceable later by
editing one component plus three SVGs, with no other file touched. The handoff
flags it for the user as a design choice they may want swapped.

**Static press copies** in `public/brand/`: `cantle-mark.svg`,
`cantle-wordmark.svg`, `cantle-mark-mono.svg`. These are standalone files with
no CSS context, so they are the one place the **literal locked hex is allowed**:
`#AA87FA` for the violet, `#0A0A0A` for the near-black. They exist for press
kits and third-party embeds, are never referenced from the app, and `public` is
already in `.prettierignore`. The inline component is the source of truth for
the geometry; the SVGs are copies and the handoff must say so, because nothing
enforces that they stay in sync.

**OG card.** `app/(marketing)/opengraph-image.tsx`, the `next/og` file
convention.

**This deviates from `PROMPT.md` §1 deliverable 3**, which asked for "logo and
OG image in `public/brand/`". The file convention is chosen instead because it
generates the `og:image` and `twitter:image` tags automatically — a static PNG
sitting in `public/brand/` would need those tags hand-written with an absolute
URL, and would not participate in the resolver chain described under
"Metadata". `public/brand/` still holds the press assets (the three SVGs
above), so the deliverable's intent is met; only the OG image moves. Flagged
here because `PROMPT.md` outranks this document's own preferences, so the
deviation has to be visible rather than silent, and it goes in the handoff.

Shape:

```
export const alt = "Cantle — borrow USDC against your xStocks"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"
export default function Image() { return new ImageResponse(<div style={…} />, { ...size }) }
```

- **Inline styles and literal hex only.** Satori does not see Tailwind and
  cannot resolve `oklch()` custom properties, so the card restates the locked
  values as literals: `#FFFFFF` background, `#0A0A0A` text, `#AA87FA` accent
  bar, `#F7F7F7` panel. This is a sanctioned exception for this one file; it
  must not leak into any `.tsx` that renders in the browser.
- **No `fonts` array.** Verified that next/og's bundled default font is
  `Geist-Regular.ttf` (`next/dist/compiled/@vercel/og/Geist-Regular.ttf`) — the
  locked theme's own typeface. No `readFile`, no asset in the 500KB budget, no
  font-loading failure mode.
- Flexbox only (`display: grid` is unsupported by Satori), no images, no data
  fetching. It takes no params, so it is statically generated at build time and
  cannot fail at request time.
- Placement inside `(marketing)/` scopes it to the marketing group.
  **Root-level brand files are untouched**: `app/favicon.ico` stays as-is, and
  `app/icon.*`, `app/apple-icon.*`, `app/opengraph-image.*`,
  `app/twitter-image.*` are not created.
- It serves at the top-level path `/opengraph-image`, which no `(app)` route
  claims. `proxy.ts`'s matcher excludes anything ending in a file extension;
  `/opengraph-image` has none, so the request does run through `proxy()` — and
  falls through to `NextResponse.next()` on both hosts (it is not in
  `APP_PATHS`, and the app-host branch only acts on `/`). So it is reachable on
  the app host too, the same exposure as `/blog`, covered by request 1.

**Metadata.** `app/(marketing)/layout.tsx` exports the marketing `metadata`;
`app/layout.tsx` is not touched. Verified in the Next 16 `generateMetadata` doc
that `metadataBase` "allows URL-based `metadata` fields defined in the current
route segment and below to use a relative path", so setting it on the group
layout covers exactly this subtree:

`metadataBase` is a **hardcoded module constant**, decided rather than deferred.
`lib/env/schema.ts` (read in full) declares only `NEXT_PUBLIC_APP_ENV`,
`NEXT_PUBLIC_PRIVY_APP_ID`, `NEXT_PUBLIC_SOLANA_RPC_URL`(+`_FALLBACK_URL`),
`NEXT_PUBLIC_POSTHOG_KEY`/`_HOST`, and the two referrer vars — there is no site
URL, and `lib/env/**` is off-limits. The rejected alternative was reading
`process.env.VERCEL_URL` or `VERCEL_PROJECT_PRODUCTION_URL` directly in the
layout: it bypasses the validated env module, and it makes a *canonical* tag
deployment-dependent, which is the opposite of what a canonical is for. Accepted
consequence: a preview deploy emits production absolute OG and canonical URLs.
That is the right failure — a preview's canonical pointing at production is
correct behaviour, and a preview's OG card is only ever scraped if someone
shares a preview link. If an env-driven origin is wanted, it is a
`lib/env/schema.ts` addition by the app agent.

```
const MARKETING_ORIGIN = "https://cantlefinance.xyz"

export const metadata: Metadata = {
  metadataBase: new URL(MARKETING_ORIGIN),
  title: { default: "Cantle — borrow USDC against your xStocks", template: "%s · Cantle" },
  description:
    "Compare live borrow terms for tokenized stocks across Kamino and Jupiter Lend, then borrow USDC on the protocol you pick — without selling.",
  applicationName: "Cantle",
  alternates: { canonical: "/" },
  // Exactly these two keys. No title, no description, no url, no images.
  // Every one of those omissions is load-bearing — see "Why the layout's
  // openGraph object is this sparse".
  openGraph: { type: "website", siteName: "Cantle" },
  twitter: { card: "summary_large_image" },
}
```

Per-page overrides:

| Route | Exports | `openGraph` declared? |
|---|---|---|
| `/` (`(marketing)/page.tsx`) | nothing; inherits `title.default` and the layout's canonical | no |
| `/blog` (`blog/page.tsx`) | `title: "Blog"`, `description`, `alternates.canonical: "/blog"` | **no** |
| `/blog/<slug>` (`generateMetadata`) | `title: meta.title`, `description: meta.description`, `alternates.canonical: "/blog/${slug}"` | **no** |
| `/blog/<unknown>` (`generateMetadata`) | `title: "Post not found"`, `alternates.canonical: null` | **no** |

The two `description` strings that are not derived from a post are pinned here,
because they are indexed SEO surface rather than copy minutiae. The layout's is
in the block above; `/blog`'s is:

```
description: "Notes on borrowing against tokenized stocks on Solana — collateral, borrow terms, liquidation, and why two protocols quote rates two different ways."
```

Everything a post emits comes from its `meta.description`, which is pinned under
"The two posts". The dialog's `Dialog.Description` is the one string left open,
and deliberately: it is in-product copy on a surface no crawler reads, so it is
the executor's call.

Every marketing page sets its own `alternates.canonical`, because `alternates`
is replaced per segment and an unset one would inherit the layout's `"/"` and
have a post claim the landing page as canonical.

`app/(marketing)/not-found.tsx` is the one page that exports no metadata at all,
and it does not need to: Next injects `noindex` for a 404, and the file never
runs a metadata function. **The unknown-slug 404 is a different case, and it
does need a line**, because `blog/[slug]/generateMetadata` still runs for a slug
that isn't in the registry — so it returns
`alternates: { canonical: null }` to suppress the inherited `"/"`. Same visible
outcome, two different mechanisms.

### Why the layout's `openGraph` object is this sparse

This is the correction of a real bug in the previous draft, which had
`blog/[slug]/generateMetadata` declare
`openGraph: { type: "article", publishedTime: meta.date }` and claimed posts
would "inherit the group card". **They would not have.** Verified in the
installed resolver, `next/dist/lib/metadata/resolve-metadata.js`:

1. `mergeMetadata` walks the segment chain and, for each key present in a
   segment's own metadata object, **replaces** the inherited resolved value:
   `case 'openGraph': newResolvedMetadata.openGraph = convertUrlsToStrings(await resolveOpenGraph(metadata.openGraph, …))`.
2. `resolveOpenGraph` builds its result **only** from the object handed to it —
   `const resolved = { ...openGraph, … }` then
   `target.images = resolveImages(og.images, …)`. It has no access to the
   parent's resolved `openGraph`, so with `images` absent, `resolved.images` is
   `undefined`.
3. `mergeStaticMetadata` runs per segment, from
   `resolveStaticMetadata(tree[2], props)`, and opens with
   `if (!staticFilesMetadata) return target`. `blog/[slug]/` has no
   `opengraph-image` file, so nothing refills `images` there.
4. `postProcessMetadata` then sets `autoFillProps.images = openGraph.images` —
   `undefined`.

Net result of the old shape: post pages would have shipped **neither**
`og:image` nor `twitter:image`.

The fix is to **declare `openGraph` in exactly one segment — the layout — and
nowhere below it.** Then `case 'openGraph'` is never reached for `/blog` or
`/blog/<slug>`, the layout's resolved `openGraph` (images included) survives
the whole chain untouched, and `mergeStaticMetadata`'s early return leaves it
alone.

That alone would freeze `og:title` and `og:description` at the layout's values,
which is why the layout declares neither. The last thing
`postProcessMetadata` does is
`inheritFromMetadata(openGraph, metadata); inheritFromMetadata(twitter, metadata)`,
and `inheritFromMetadata` fills `target.title` from `metadata.title` when
`!hasTitle(target)`, and `target.description` from `metadata.description` when
the target has none. Both run on the **final merged** metadata. So:

- Leave `openGraph.title` and `openGraph.description` undeclared → each page's
  own resolved `title` (already run through the `"%s · Cantle"` template) and
  `description` flow into `og:title` / `og:description`. A post shares as
  "<post title> · Cantle", not as the site default.
- Declare them → `hasTitle(openGraph)` is true, the inherit is skipped, and
  every page shares under the landing page's title. That is the trap.

`url` is omitted for the same reason in reverse: `resolveOpenGraph` sets
`resolved.url = openGraph.url ? resolveAbsoluteUrlWithPathname(…) : null`, so a
declared `url: "/"` would resolve once, at the layout, and then every post
would emit `og:url` pointing at the landing page. Omitted, `og:url` is simply
not emitted, and `alternates.canonical` carries the per-page URL signal — which
is the tag that actually matters.

**Accepted cost:** posts get `og:type=website`, not `article`, and emit no
`article:published_time`. The alternative that keeps `type: "article"` is to add
`app/(marketing)/blog/[slug]/opengraph-image.tsx` so that segment has its own
`staticFilesMetadata.openGraph` and the refill branch at step 3 fires. It is
rejected: it adds a file and a per-post build-time PNG render to buy two
`<meta>` tags that no major scraper renders differently, and it would reverse
the "per-post OG images — out of scope" decision. If per-post OG cards are ever
wanted, that file is the place, and `type: "article"` comes back with it.

### Why there is no `twitter-image.tsx`

Settled by reading Next 16.3.4's own resolver,
`node_modules/next/dist/lib/metadata/resolve-metadata.js`, rather than inferring
it from the docs (which describe the two file conventions separately and state no
cross-fallback):

1. `mergeStaticMetadata()` folds the `opengraph-image` file convention into
   `target.openGraph.images`, but **only when the segment's own metadata object
   does not already carry an `images` key** — the guard is literally
   `!source?.openGraph?.hasOwnProperty('images')`.
2. `postProcessMetadata()` then runs (it is the last thing `accumulateMetadata`
   does). Under `if (openGraph)`, it computes
   `hasTwImages = Boolean(twitter?.hasOwnProperty('images') && twitter.images)`
   and, when that is false, sets `autoFillProps.images = openGraph.images`. Since
   `metadata.twitter` exists, it `Object.assign`s the resolved images onto it
   field-by-field.

So `twitter:image` **is** derived from the sibling `opengraph-image`, and
declaring `twitter: { card: "summary_large_image" }` does not block it, because
the auto-fill is per-field, not all-or-nothing. A `twitter-image.tsx` would be
a duplicate build-time render of the same PNG.

Three rules fall out of that, and all three are hard:

- The layout's `openGraph` object **must exist** (the auto-fill is inside
  `if (openGraph)`) and **must not declare `images`** — declaring it suppresses
  the file convention at step 1.
- The `twitter` object **must not declare `images`** either, or step 2 skips the
  auto-fill and the card ships with no image.
- **No segment below the layout may declare `openGraph` at all**, because the
  merge replaces rather than merges and only the `(marketing)` segment has an
  `opengraph-image` file to refill from. This is the rule the previous draft
  got wrong; the mechanism and the accepted cost are in "Why the layout's
  `openGraph` object is this sparse".

Because the third rule holds, the resolved `openGraph.images` populated at the
`(marketing)` segment is what every route below it — `/`, `/blog`, and each
`/blog/<slug>` — carries into `postProcessMetadata`, so the `twitter:image`
auto-fill fires on all of them. The build check in "Testing" asserts it on two
routes, not one, precisely because the landing page is the easy case.

## Analytics

Catalog-first, per `.kiro/steering/analytics.md`: the `EventMap` entry **and**
its `EVENT_AREA` mapping land in `lib/analytics/events.ts` **before** any call
site. `capture`'s generic parameter makes a missing entry a typecheck failure,
so this is enforced, not just convention.

The additive edit to `lib/analytics/events.ts` — **new lines only. No existing
line is changed, reflowed, or removed, and `FeatureArea` is not touched:**

```
/** Where a waitlist dialog was opened from. Mirrored by WaitlistDialog's prop. */
export type WaitlistTrigger = "nav" | "hero" | "closing_band" | "blog_post"

// inside EventMap
  /** One per dialog open. Carries the trigger location only — never an email. */
  waitlist_dialog_opened: { trigger: WaitlistTrigger }
  /** One per blog post view, client-side. */
  blog_post_viewed: { slug: string }

// inside EVENT_AREA
  waitlist_dialog_opened: "waitlist",
  // Placeholder area: marketing content has no FeatureArea member yet.
  // Flip to "marketing" once request 6 lands. See cantle-marketing-site design.md.
  blog_post_viewed: "system",
```

### Why `FeatureArea` is left alone

The previous draft widened it to `… | "marketing"` and called that part of the
additive carve-out. It is not, and the "Ownership note" now says so: `PROMPT.md`
§1 authorises *"add the entry (it's additive, so it merges cleanly)"* while §1
"Files you must NOT touch" lists `seeker/lib/**`, so the exception reaches
adding `EventMap` keys and `EVENT_AREA` entries and no further. Two concrete
reasons the extension does not survive contact:

- It is **the one line in this spec that cannot merge cleanly** with the app
  agent on `foundation`, which contradicts the clause it was justified by.
- `lib/` is not prettier-ignored and the widened line is 83 characters against
  `printWidth: 80`, so `bun run format` reflows a 2-line declaration into 8 —
  an edit to existing lines, not an addition.

Three options were on the table. **(a) is chosen**: add the two keys and two
mappings only, map `blog_post_viewed` to the existing `"system"` area with the
placeholder comment above, and file the union change as **request 6**. (b) —
have the app agent land `FeatureArea | "marketing"` on `foundation` first, then
rebase — is strictly better on accuracy but makes commit 1 of this work block on
another agent's turnaround, for one string in one event's metadata. (c) —
drop `blog_post_viewed`, which is not a `PROMPT.md` deliverable — throws away
the only signal the blog will ever emit to avoid a one-word compromise.

What (a) costs, stated plainly: for as long as request 6 is unlanded,
`blog_post_viewed` is filed under `system`, which is wrong but *visibly* wrong —
the comment sits on the line and the request is in the handoff. The fix is a
one-word diff on one line, with no call-site change, because `feature_area` is
derived from `EVENT_AREA` inside `commonProps` and no caller passes it.

- Names are `snake_case` `object_action` past tense, matching
  `wallet_connected` / `waitlist_joined`. Properties are `snake_case`.
- **`WaitlistTrigger` is declared once, here, and imported by
  `waitlist-dialog.tsx`** — not declared in the component and re-inlined in the
  `EventMap` entry. Two copies of that union is exactly the drift the
  catalog-first rule exists to prevent, and a named property type matches the
  file's existing `TxAction` precedent.
- **`WaitlistTrigger` has four members because there are four call sites, and
  two of them used to collapse into `"footer"`.** The landing page's closing
  band and the foot of a blog post are different surfaces; `"footer"` also named
  a place (`site-footer.tsx`) that renders no trigger at all. Since `trigger` is
  the only property this event carries, collapsing them would have thrown away
  the whole signal. `"closing_band"` and `"blog_post"` fix it.
- `waitlist_dialog_opened` maps to the existing `"waitlist"` area because it is
  a step in that funnel, immediately upstream of `waitlist_joined`. That mapping
  needs no new area and is final.
- `blog_post_viewed` maps to `"system"` **as a documented placeholder**, because
  no existing area describes marketing content and the union is not this spec's
  to widen — see "Why `FeatureArea` is left alone" and request 6.
- `capture()` from `@/lib/analytics/client`, **no key guard** at the call site —
  the module already no-ops without `NEXT_PUBLIC_POSTHOG_KEY` and already
  swallows its own exceptions. `feature_area` and `app_env` come from
  `commonProps`; callers never pass them.
- Call sites: `waitlist-dialog.tsx` fires `waitlist_dialog_opened` inside
  `onOpenChange` when `open === true`, with the component's `trigger` prop as
  the only property — four instances, one per trigger value in the table under
  "Waitlist dialog". `blog-post-view.tsx` fires `blog_post_viewed` in a
  `useEffect` keyed on `slug` and renders `null`.
- **`blog_post_viewed` double-counts in development only.** React Strict Mode
  double-invokes effects in dev, so a local page view fires twice; production
  fires once. No `useRef` latch is added — it would hide the dev double-fire
  without changing production behaviour, and the dev `app_env` already
  separates the two in PostHog. Noted so the number is not mistaken for a bug
  later.
- `mobile-nav.tsx` fires **no** event. The nav menu opening is not a funnel
  step, and the waitlist CTA inside it is a `WaitlistDialog` with
  `trigger="nav"`, which already reports itself.
- **No email, and nothing derived from one, in any event.** The dialog never
  reads the form's state; the email is submitted by `WaitlistForm` straight to
  `/api/waitlist` and lives only in Postgres. `sanitizeProps` is a second line
  of defence, not the plan.
- No new server-side event. `waitlist_joined` is fired by the existing route
  handler and hardcodes `source: "app_domain"` (verified in
  `app/api/waitlist/route.ts`), which will mislabel marketing-host signups.
  That file is off-limits; it becomes a request, not a workaround. No
  client-side substitute event is invented to paper over it.

## Error handling

Every failure path, concretely:

| Operation | Failure condition | Recoverable? | What the caller gets | Logged? |
|---|---|---|---|---|
| `postBySlug(slug)` in `blog/[slug]/page.tsx` | slug not in `BLOG_POSTS` | fatal for the route | `notFound()` → real `404` + `app/(marketing)/not-found.tsx` inside the marketing layout, with Next's injected `noindex`. **Identical in `next dev` and production**, because `dynamicParams` is left at its default — see "Why `dynamicParams` stays at its default" | no — an expected 404 is not an error |
| Dynamic segment request | any slug outside `generateStaticParams` | fatal for the route | the page function runs, finds nothing, and the row above applies. The route is *not* short-circuited at the routing level | no |
| Request to a URL matching no route in the app | e.g. `cantlefinance.xyz/pricing` | fatal for the route | Next's **default** 404, which follows `prefers-color-scheme` and may render dark. Not fixable here: it needs root `app/not-found.tsx`, outside this spec's ownership (request 5) | no |
| Render-time throw in any marketing component or `formatPostDate` | a bug, not an input | fatal for the route | Next's default error boundary. **No `(marketing)/error.tsx` is created** — accepted because every input to every marketing component is a module-scope literal, so there is no runtime data that can fail. Listed rather than omitted, so this table's "every failure path" claim stays true | build or server log |
| `generateMetadata` for an unknown slug | same | recoverable | returns `{ title: "Post not found", alternates: { canonical: null } }`; the page still 404s. The explicit `canonical: null` stops the 404 inheriting the layout's `"/"`. Must not throw — a throw here becomes a 500 instead of a 404 | no |
| `capture("waitlist_dialog_opened", …)` | no PostHog key, or posthog-js throws | recoverable, invisible | nothing; the dialog opens either way | no — `capture` swallows internally by design |
| Waitlist submit, HTTP 400 | malformed or over-length email | recoverable | `WaitlistForm` sets `aria-invalid`, shows "Enter a valid email address." in its `aria-live` region, makes no second request | no |
| Waitlist submit, HTTP 500 or network failure | database down, offline | recoverable | `WaitlistForm` shows "Something went wrong. Try again in a minute." | server-side only, and never with the email |
| Dialog closed mid-submit (Escape / backdrop) | user dismisses while pending | recoverable | the `fetch` completes and its result is discarded with the unmounted form; the row is still written server-side. No error surfaced | no |
| OG image generation | a throw inside `ImageResponse` | fatal at build | `bun run build` fails | build log |
| Ticker logo missing from `public/logos/` | a future registry entry without a PNG | degraded | broken image box; `alt=""` so screen readers are unaffected and the symbol text still names it | browser console only |
| Ticker whose `category` is absent from `XSTOCK_CATEGORIES` | someone widens `XStockCategory` without adding the display row | degraded | the ticker is **silently omitted** from the grid — the grid iterates categories and filters, so an unmatched entry falls through no group. Keeping the two in sync belongs to the `add-xstock-or-market` skill, not to this component | no |
| Prettier/format | n/a | — | `app/(marketing)/` is in `.prettierignore`, so `format`/`format:check` skip it; style is hand-matched | — |

All ten logo files for the current registry are present and verified
(`public/logos/{tslax,spyx,qqqx,nvdax,aaplx,googlx,metax,mstrx,hoodx,crclx}.png`),
so that degraded case is a future-proofing note, not a live defect.

The uncategorised-ticker row is the same kind of note, and the type system
narrows it further than the review assumed: `XStockCategory` is a **closed**
union, `"stocks" | "indices"`, and `XSTOCK_CATEGORIES` is typed
`readonly { id: XStockCategory; label: string }[]` and lists both members
(verified in `lib/jupiter/xstocks.ts`). So the gap is unreachable today — an
`XStock` cannot carry a `category` outside the union — and becomes reachable
only if someone adds a third member to `XStockCategory` and does not add its
display row. **An "Other" group rendered from the set difference was considered
and rejected**: it would put an unlabelled bucket on a marketing page to guard
against a two-line mistake in a file this spec does not own, and a missing
display label is the registry's bug to fix, not a shape for the grid to invent.

## Input validation

| Input | Source | Required | Type / limits | On failure |
|---|---|---|---|---|
| `params.slug` | URL path segment | yes | string; must exactly equal a `BlogPostMeta.slug`. Case-sensitive. Slugs are `[a-z0-9-]+` by construction, so no decoding or sanitising is needed — an exact registry match is the whole validation | `404` (see table above) |
| `searchParams` | — | — | **not read anywhere in the group**, deliberately: reading it opts the route into request-time dynamic rendering | n/a |
| email | the dialog's form field | yes | owned by `lib/waitlist/schema.ts`: trimmed, lowercased, `z.email()`, `max(254)`. **Not re-validated in marketing code** — one rule, one place | inline error, no network call |
| honeypot `website` | hidden input inside `WaitlistForm` | no | string, `max(200)` | server replies `200` and stores nothing; indistinguishable from success by design |
| `NEXT_PUBLIC_POSTHOG_KEY` | env, read inside `lib/analytics` | no | string | `capture` no-ops; no call-site guard |

## Invariants and which layer owns them

1. **Exactly one route resolves to `/`.** Owned by the commit itself (staging),
   verified by `bun run build`. Not enforceable in code — which is why the
   procedure above is explicit.
2. **One waitlist form implementation.** Owned by `waitlist-dialog.tsx`, which
   imports `WaitlistForm`. Checked by a grep: `<form` must not appear anywhere
   under `components/marketing/` or `app/(marketing)/`.
3. **No raw colour literals or arbitrary values in rendered code.** Owned by
   every component; checked by **the exact command under "The locked-theme
   contract" → Enforcement**, which covers `app/(marketing)`,
   `components/marketing`, **and `content/blog`**, already excludes
   `app/(marketing)/opengraph-image.tsx` in its own pipeline, and never reaches
   `public/brand/*.svg`. Those two files are the only exceptions, both outside
   the browser's CSS context. Do not restate or re-derive the command here —
   there is one copy of it, it runs as `/usr/bin/grep` because this shell
   aliases `grep` to ripgrep, and it is the one that runs.
4. **The "Kamino only" tag is derived, never listed.** Owned by
   `supported-xstocks.tsx` through `isKaminoOnly`. Checked by a grep: the string
   `"Kamino only"` appears exactly once, and no ticker symbol is hardcoded in
   `components/marketing/`.
5. **No invented figures.** Owned by `what-we-compare.tsx` **structurally** —
   the component accepts no numeric props, so there is no parameter a number
   could be passed through. Reviewable by reading one signature.
6. **Every event name exists in `EventMap` before it is called.** Owned by
   `lib/analytics/events.ts`; enforced by `capture`'s generic at typecheck.
7. **No email in telemetry.** Owned by `waitlist-dialog.tsx` (it passes only
   `trigger`), with `sanitizeProps` as defence in depth.
8. **Every route that resolves to content is statically prerendered.** Owned by
   the page files: no `searchParams`, `cookies()`, `headers()` or
   `connection()`, and no `new Date()` in render. Verified by the build output
   listing `/`, `/blog`, and both `/blog/<slug>` paths as prerendered. The only
   on-demand render in the group is an unknown slug, which renders a 404 and no
   content.
9. **`openGraph` is declared in exactly one segment.** Owned by
   `(marketing)/layout.tsx`. Checked by a grep: `openGraph` appears once under
   `app/(marketing)/`. This is what keeps `og:image` and `twitter:image` on the
   blog routes — see "Why the layout's `openGraph` object is this sparse".
10. **Numeral styling lives in exactly three files.** Owned by `num.tsx`,
    `post-date.tsx`, and `what-we-compare.tsx`. Checked by a grep: `font-mono`
    paired with a numeric expression must not appear outside those three under
    `components/marketing/`, `app/(marketing)/`, or `content/`. Everything else
    renders numerals through `<Num>`. This is the structural half of the
    numerals rule — see "The locked-theme contract".
11. **Every component handed to a Base UI `render` prop forwards its props.**
    Owned by each wrapper (`text-link.tsx` here; `components/ui/button.tsx`
    already does). Not typecheckable — `render` accepts any `ReactElement` — so
    it is checked by reading the wrapper: a rest spread onto the DOM element,
    with `className` destructured out first. See the general rule under "The
    remaining primitives".

## Accessibility and responsive bars

- A skip link is the first focusable element in the marketing layout:
  `<a href="#main" className="sr-only focus:not-sr-only …">Skip to content</a>`,
  with `id="main"` on the `<main>`.
- Exactly one `<h1>` per page. Sections use `<h2>` and
  `<section aria-labelledby>` pointing at it. Heading levels never skip.
- Every interactive element is a real `<button>` or `<a>`. Inline links go
  through `text-link.tsx`, which carries
  `rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50`
  so focus is visible on text links, not just buttons.
- Meaning is never carried by colour alone: "Kamino only" is a word, the
  comparison placeholders carry `sr-only` text, and the form's error state sets
  `aria-invalid` **and** shows a message in an `aria-live` region.
- The table uses `<caption>`, `<th scope="col">`, and `<th scope="row">`.
- Ticker logos are `alt=""` + `aria-hidden` next to their visible symbol text,
  so nothing is announced twice.
- Dialog a11y comes from Base UI, as tabulated above, and the same table
  applies to the mobile nav — it is the same `Dialog` primitive at the same
  `modal` default, so focus trap, scroll lock, Escape, and focus return are
  identical. Its icon-only trigger carries `aria-label="Open menu"`.

Responsive checks at **375 / 600 / 640 / 1280 px**, with **no horizontal page
overflow at any of them**. 600 and 640 are both in the list on purpose: 600 is
the width the steering doc names, 640 is where `sm:` actually fires, so the pair
brackets the layout switch (see the breakpoint note below). The known overflow
risks and their fixes:

1. **Ticker grid** (10 cards, long names like "MicroStrategy"):
   `grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5`, each card
   `flex min-w-0 items-center gap-2` with `truncate` on the name. `min-w-0` is
   the load-bearing part — without it a flex child refuses to shrink below its
   content and pushes the grid wider than the viewport.
2. **Comparison table**: three narrow columns (metric + two protocols) with
   `text-sm`, em-dash value cells, and the explanatory text in the `<caption>`
   rather than in the cells, so it fits 375px without scrolling. A
   `overflow-x-auto` wrapper is kept as a safety net for a future real value
   that is wider than expected.
3. `CodeBlock` carries its own `overflow-x-auto`, so a long code line in a post
   scrolls inside the block instead of widening the document.

**Breakpoint note — resolved, not open.** `.kiro/steering/design.md` and
`PROMPT.md` §4 both say "`sm` breakpoint 600px". Nothing in the CSS chain
defines one. `app/globals.css`, read in full, declares the `:root` / `.dark`
token sets, the `@theme inline` `--color-*` / `--radius-*` / `--font-heading` /
`--spacing` mappings, the base layer, and a `tabular-nums` utility — and **no
`--breakpoint-*`**. `node_modules/shadcn/dist/tailwind.css` (the file behind the
`@import "shadcn/tailwind.css"`), read in full, contains only keyframes,
`data-*` custom variants, and the `no-scrollbar` / `scroll-fade*` / `shimmer*`
utilities — also **no `--breakpoint-*`**. Tailwind 4's default `sm: 40rem`
therefore governs and `sm:` fires at **640px**.

**This is a steering conflict, and it is escalated rather than reinterpreted.**
`.kiro/steering/design.md` says `sm` is 600px; the CSS says 640px; steering
outranks a spec document. The previous draft closed the gap by reading the
steering line as "a note about the source design's grid rather than a configured
token" — a reading steering does not offer, made by the implementing agent about
a doc it does not own. That framing is **withdrawn**. The discrepancy is
**request 7** to the Planner and the app agent.

What this spec does in the meantime: **target 640px**, because that is what the
compiled CSS actually does, and review at both 600 and 640 so the layout switch
is bracketed either way. Nothing is overridden — `globals.css` is read-only, and
a breakpoint change would move every existing `(app)` screen too. The only
practical effect of the resolution landing either way is which review width
exercises which layout, which the 600/640 pair already covers, so this is
non-blocking.

### Mobile nav: built, with `Dialog` rather than `Drawer`

The previous draft omitted a mobile nav on the grounds that "a hamburger menu
would need a Popover, Drawer, or Menu primitive, and `components/ui/` cannot be
added to." **That premise was false and is withdrawn.** `@base-ui/react@1.8.0`
ships `drawer`, `popover`, `menu`, and `navigation-menu` (verified by listing
`node_modules/@base-ui/react/`, and `drawer/index.parts.d.ts` exports `Root`,
`Trigger`, `Portal`, `Backdrop`, `Viewport`, `Popup`, `Title`, `Description`,
`Close`, `Content`, `SwipeArea`, `Indent`, `Handle`), and this design already
imports `@base-ui/react/dialog` directly into `components/marketing/` without
going near `components/ui/`. Any of them is reachable by the same route at zero
dependency cost. `PROMPT.md` §1 deliverable 4 says "Mobile matters; most launch
traffic is mobile", so hiding the only navigation the site has below `sm` was
not defensible.

**`components/marketing/mobile-nav.tsx`**, `"use client"`, `sm:hidden`. It is
the **one controlled `Dialog.Root` in this spec** — the waitlist dialogs
stay uncontrolled. One `useState` is the whole cost, and it is what lets each
nav link stay a real `<a>` while still closing the menu before the jump:

```tsx
const [open, setOpen] = useState(false)

<Dialog.Root open={open} onOpenChange={setOpen}>
  <Dialog.Trigger
    render={
      <Button variant="ghost" size="icon" aria-label="Open menu">
        <IconMenu2 aria-hidden />
      </Button>
    }
  />
  <Dialog.Portal>
    <Dialog.Backdrop className="fixed inset-0 bg-foreground/20" />
    <Dialog.Viewport className="fixed inset-0 flex items-start justify-stretch overflow-y-auto">
      <Dialog.Popup className="w-full border-b border-border bg-background p-6">
        <Dialog.Title className="text-xl">Menu</Dialog.Title>
        <nav className="flex flex-col gap-4">
          {/* the same four links the sm:flex nav shows. Each closes itself. */}
          <TextLink href="#how-it-works" onClick={() => setOpen(false)}>
            How it works
          </TextLink>
          {/* #what-we-compare, #supported-xstocks, /blog — same shape */}
        </nav>
        <Dialog.Close render={<Button variant="outline" size="sm">Close</Button>} />
      </Dialog.Popup>
    </Dialog.Viewport>
  </Dialog.Portal>
</Dialog.Root>
```

- **`Dialog`, not `Drawer`, and that is the one real constraint here.** The
  Drawer's positioning and swipe contract is expressed entirely in
  arbitrary-value utilities — its own documented Tailwind example needs
  `[transform:translateX(var(--drawer-swipe-movement-x))]`,
  `data-ending-style:[transform:…]`, `w-[calc(20rem+3rem)]`,
  `[--viewport-padding:0px]`, and `supports-[-webkit-touch-callout:none]:…`.
  Every one of those is a `-[` match, which this spec's own Enforcement grep
  forbids, and there is no utility equivalent for `--drawer-swipe-movement-x`.
  A Drawer stripped of them is a panel with a dead swipe gesture. `Dialog`
  reaches the same place with semantic utilities only: `fixed inset-0`,
  `items-start justify-stretch`, `w-full`.
- **Each nav link closes the menu from its own `onClick`, and is *not* wrapped
  in `Dialog.Close`.** Pressing an anchor must close the menu and *then* jump —
  otherwise the section scrolls underneath an open modal with page scroll
  locked. `scroll-mt-16` on `Section` applies once it closes. The previous draft
  wrapped each link in `<Dialog.Close nativeButton={false} render={<TextLink
  …/>} />`, and that construct had two defects, both verified in the installed
  1.8.0 source and both invisible to the Done_Gate:

  1. **The injected props were discarded.** `internals/useRenderElement.mjs`
     ends in `React.cloneElement(render, mergedProps)` (line 141), and
     `dialog/close/DialogClose.mjs` feeds it
     `props: [{ onClick: handleClick }, elementProps, getButtonProps]`. So Base
     UI clones the element in `render` and hands it `onClick`, `ref`, `role`,
     `tabIndex`, and the keyboard handlers **as props on that component**. The
     old `TextLink` signature accepted only `{ href, children, className }` and
     forwarded nothing, so every injected prop was dropped and the menu never
     closed — the exact failure the construct existed to prevent. `render` is
     typed `React.ReactElement | ComponentRenderFn`, so this typechecks, lints,
     and builds.
  2. **`nativeButton={false}` is the wrong tool for a link.**
     `internals/use-button/useButton.mjs` merges, as its last argument,
     `isNativeButton ? { type: 'button' } : { role: 'button' }` (lines 177–181,
     verified). So the flag would have produced
     `<a href="#how-it-works" role="button">` — a link announced as a button,
     with no link affordance. The flag's own doc comment ("Set to `false` if the
     rendered element is not a button") is accurate about *when* to set it; the
     draft never checked *what it does*.

  A controlled `Root` plus a per-link `onClick` avoids both. `TextLink` is also
  now a transparent wrapper (see "The remaining primitives"), so its `onClick`
  reaches the `<a>`; the two fixes are independent and both are needed. **The
  trailing `Dialog.Close` stays**, wrapping the owned `Button` at its default
  `nativeButton` — `Button` renders a real `<button>` and does spread `...props`,
  so that composition was always correct.
- `modal` stays at its default `true`, same as the waitlist dialog: focus trap,
  scroll lock, inert backdrop, Escape to close, focus returned to the
  hamburger. A `Dialog.Close` button lives inside the popup for the touch
  screen-reader reason `DialogRoot.d.ts` states verbatim.
- The trigger is `<Button variant="ghost" size="icon">` — an existing variant
  and an existing size on the owned primitive, no restyle — with
  `aria-label="Open menu"` because its only child is an `aria-hidden`
  `IconMenu2` (verified present at
  `@tabler/icons-react/dist/esm/icons/IconMenu2.mjs`).
- It contains **no** waitlist form and no second CTA: the header's
  `<WaitlistDialog trigger="nav" />` is visible at every width, including inside
  the hamburger's own row, so putting another one in the menu would double-count
  the `"nav"` trigger.

Below `sm` the header is therefore logo + waitlist CTA + hamburger, and the
hamburger holds the same four links the `sm:flex` nav shows. The footer carries
those links too, as the always-visible fallback.

## Testing

**Unit (`bun test`, `content/blog/registry.test.ts`)** — the Done_Gate only
requires `bun test` for transaction and risk/decimal math, so these are added
because they are cheap and catch real drift, not because the gate demands them:

- every `meta.slug` is unique;
- every `meta.slug` matches `^[a-z0-9-]+$` — this is the case that **enforces**
  the charset claim the "Input validation" table relies on to skip all slug
  decoding and sanitising. Without it that claim is asserted, not checked;
- every `meta.date` matches `^\d{4}-\d{2}-\d{2}$`;
- `BLOG_POSTS` is ordered strictly newest-first;
- `postBySlug` returns the right post for each registry slug and `undefined`
  for an unknown one;
- `formatPostDate("2026-10-07") === "07 Oct 2026"` — a fixed input to a fixed
  output, which is what pins the formatter to being locale-free **and**
  zero-padded. A second case,
  `formatPostDate("2026-10-17") === "17 Oct 2026"`, pins the pair to equal
  width, which is the whole reason `PostDate` carries `tabular-nums`.

The registry is a fixed two-element array, so these are example-based cases.
`fast-check` is installed and available, but property testing a two-row literal
buys nothing; the invariants above are the whole surface.

**Not unit tested** (verified: no jsdom, no happy-dom, no `@testing-library/*`
in `package.json`, and adding one needs a dependency): both dialogs' focus
behaviour, the rendered table, the grid at each breakpoint, and the mobile nav's
close-then-scroll ordering. These are verified by hand and that is stated in the
handoff rather than quietly skipped.

**Build / integration:** `bun run build` must pass and must list `/`, `/blog`,
and both `/blog/<slug>` paths as prerendered. `/opengraph-image` must render a
PNG.

**The OG check runs on two routes, not one.** The built HTML for `/` **and** for
one `/blog/<slug>` must each contain an `og:image` and a `twitter:image`. The
landing page is the easy case — the `(marketing)` layout is the last segment to
touch `openGraph` there, so the file convention fires no matter what. A post
page is the case that catches the bug described under "Why the layout's
`openGraph` object is this sparse": if any segment below the layout ever
declares `openGraph`, both tags vanish from posts and `/` keeps passing. Assert
on the tag's **presence and a URL beginning `/opengraph-image`**, not on an
exact string — Next appends a cache-busting query to a code-generated image
route's URL.

Also assert on the post page that `og:title` is the post's title and not the
site default, since that is the other half of the same mechanism
(`inheritFromMetadata`).

**404 check:** request a slug that is not in the registry. It must render
`app/(marketing)/not-found.tsx` inside the marketing chrome — light surface,
header and footer present — and it should return HTTP `404`. Run it against the
production build, not just `next dev`, because the previous draft's
`dynamicParams = false` made exactly this case differ between the two. **The
status half of this check is soft, on the documented caveat quoted under
"Routes":** `not-found.md` says Next returns `200` for streamed responses and
`404` for non-streamed ones. Nothing in the group streams, so `404` is expected;
if the build returns `200`, record it in the handoff and leave the UI alone
rather than engineering around it. The rendered-chrome half is the hard part of
the check.

**Manual:** keyboard-only walkthrough of all four `WaitlistDialog` triggers and
the mobile nav (open with Enter and Space, focus lands in the email field for
the waitlist / the first link for the menu, Tab cycles inside the popup and does
not escape it, Escape closes, focus returns to the trigger that opened it, and a
nav anchor closes the menu before scrolling — the last one is the specific
regression the HIGH review finding found, so confirm page scroll is *unlocked*
after the jump, not just that the section is in view); 375 / 600 / 640 / 1280px
with no horizontal scrollbar, including the hamburger appearing below 640 and
disappearing at and above it; the waitlist popup at 375px **and at a 400px-tall
viewport**, where it must scroll inside `Dialog.Viewport` with its title
reachable rather than overflowing both edges;
`curl -H "Host: cantlefinance.xyz" http://localhost:3000/` and
`/blog`; `curl -H "Host: app.cantlefinance.xyz" http://localhost:3000/` still
landing on the waitlist page.

**Done_Gate:** `bun run typecheck`, `bun run lint`, `bun run format`, `bun test`,
`bun run build`, plus the hex / arbitrary-value grep **exactly as written under
"The locked-theme contract" → Enforcement** — copied, not retyped. It runs as
`/usr/bin/grep` (this shell aliases `grep` to ripgrep, which rejects the flag
combination), covers `app/(marketing)`, `components/marketing`, **and
`content/blog`**, and excludes `opengraph-image.tsx` and `href="#` in its own
pipeline, so it passes on this design's own tree. A non-empty result is a gate
failure; an error on stderr is **also** a gate failure, not a pass.

Formatting coverage, from `.prettierignore` read in full (`dist/`,
`node_modules/`, `.next/`, `.turbo/`, `coverage/`, `pnpm-lock.yaml`,
`.pnpm-store/`, `bun.lock`, `public`, `AGENTS.md`, `app/(marketing)/`):

| Path | `format` / `format:check` |
|---|---|
| `app/(marketing)/**` | **excluded** — hand-matched to the project style |
| `public/brand/*.svg` | excluded twice over: `public` is ignored, and the script only globs `**/*.{ts,tsx,mts}` |
| `components/marketing/**`, `content/**` | covered, formatted normally |

So the largest part of this work is outside CI's `format:check`. Those files are
written by hand to `.prettierrc`: `semi: false`, `singleQuote: false`,
`trailingComma: "es5"`, `tabWidth: 2`, `printWidth: 80`, LF endings, `@/`
imports. Class strings still get sorted inside `cn()` and `cva()` in
`components/marketing/**` because both are registered as `tailwindFunctions`;
inside `app/(marketing)/**` they do not, so keep class lists there short enough
to order by hand.

Per `agent-workflow.md`: fix only gate failures originating in owned files. Any
failure in `app/(app)/**`, `lib/**` (beyond the events carve-out),
`components/ui/**`, or another agent's in-progress file is listed in the handoff,
not fixed.

## Git

Branch `marketing` only — verified checked out. Never commit to `foundation`,
never push to `main`, never force-push, never rebase. Stage by name; never
`git add -A` or `git add .`. Quote paths containing parentheses.

Four commits, each leaving a tree that builds:

1. `feat(marketing): catalog waitlist dialog and blog view events` —
   `seeker/lib/analytics/events.ts` only. Additive. Lands first so every later
   call site typechecks.
2. `feat(marketing): brand mark and press assets` —
   `seeker/components/marketing/cantle-logo.tsx`, `seeker/public/brand/*.svg`.
3. `feat(marketing): landing page, waitlist dialog, and marketing route group` —
   `seeker/app/(marketing)/{layout,page,not-found,opengraph-image}.tsx`, the rest
   of `seeker/components/marketing/**` (including `mobile-nav.tsx`), **and the
   deletion of `seeker/app/page.tsx`**. This is the atomic collision commit;
   `bun run build` must be green before it is made.
4. `feat(marketing): file-based blog with two posts` —
   `seeker/app/(marketing)/blog/**`, `seeker/content/blog/**`,
   `seeker/components/marketing/{post-card,post-date,blog-post-view}.tsx`,
   `seeker/components/marketing/prose/**`.

Commit 3 carries `(marketing)/not-found.tsx` even though its first consumer is
the blog in commit 4: it is the group's 404 boundary, it is valid on its own,
and landing it early means commit 4 never has a window where an unknown slug
falls through to the default 404.

Commit 3 is the one with a hard ordering constraint. Commits 2 and 4 could merge
into 3 if the tree is simpler to keep green that way; commit 3's add+delete
pairing is the only thing that cannot be split.

## Handoff

`.kiro/specs/cantle-marketing-site/handoffs/marketing-1.md`, in the
`agent-workflow.md` format: files changed, Done_Gate results
(typecheck / lint / test / build / format, with the `app/(marketing)/` prettier
exclusion called out), deviations, and open questions. It must also record:

- the `app/page.tsx` deletion and which commit carries it;
- that `public/brand/*.svg` duplicates the inline logo geometry with nothing
  enforcing sync;
- that `opengraph-image.tsx` and `public/brand/*.svg` are the only files
  containing literal hex, and why;
- the brand mark geometry, flagged explicitly as a design choice the user may
  want swapped (one component plus three SVGs);
- whether the built HTML for **both** `/` and one `/blog/<slug>` carried
  `og:image` and `twitter:image`, since the absence of `twitter-image.tsx` and
  the single-segment `openGraph` rule both rest on that auto-fill;
- that `lib/analytics/events.ts` gains **two `EventMap` keys and two
  `EVENT_AREA` entries and nothing else** — `FeatureArea` is deliberately not
  widened, so `blog_post_viewed` is filed under `"system"` as a commented
  placeholder until request 6 lands;
- a request to the **Planner** to record the ownership carve-out in steering,
  not only in this spec: one line in `.kiro/steering/marketing-app-split.md`
  reading *"Exception: the `cantle-marketing-site` spec owns
  `app/(marketing)/**`, `components/marketing/**`, `content/**`, and
  `public/brand/**` for the duration of that spec; see its `PROMPT.md` §1."*
  `PROMPT.md` §1 and §2 are a sound basis for the carve-out, but `AGENTS.md` and
  `marketing-app-split.md` still say the opposite and steering formally
  outranks a spec, so every future agent re-litigates it. **This is a handoff
  item, not an edit** — steering is not this spec's to change either;
- the deviation from `PROMPT.md` §1 deliverable 3 on OG image placement;
- that an unmatched marketing URL still gets Next's default 404 until the app
  agent adds root `app/not-found.tsx` (request 5);
- the manual-only a11y and responsive verifications, including which widths
  were checked and that the mobile nav was walked by keyboard;
- the requests below.

### Requests for the app agent and the Planner

Written as requests. None of these files are edited, staged, checked out,
restored, or stashed by this work. Requests 1–6 are the app agent's; request 7
is either the app agent's or the Planner's depending on which resolution they
pick. **All seven are non-blocking** — the spec ships correctly without any of
them, and each one says what the cost of leaving it unlanded is.

1. **`proxy.ts` does not keep marketing routes off the app host.** Verified: for
   the app host the rule is `if (pathname !== "/") return NextResponse.next()`,
   so `app.cantlefinance.xyz/blog` and `app.cantlefinance.xyz/blog/<slug>` will
   serve the marketing pages — duplicate content, and the wrong surface
   (`(marketing)` is light, the app host is meant to be dark). `(dev)/spike` has
   the same exposure. Proposed resolution: on the app host, 307-redirect any
   path that is not in `APP_PATHS` to the marketing host, mirroring the existing
   marketing-host rule. Owner: app agent, `proxy.ts`. Non-blocking for this
   spec; it is a launch-correctness issue.
2. **`waitlist_joined` hardcodes `source: "app_domain"`.** Verified in
   `app/api/waitlist/route.ts`. Every signup from the marketing dialog will be
   attributed to the app domain, so the two surfaces cannot be told apart in
   PostHog. Proposed resolution: widen the `EventMap` entry to
   `source: "app_domain" | "marketing_site"` and have the route derive it (from
   the `Origin`/`Referer` host, or from a field `WaitlistForm` sends). It needs
   both `events.ts` and `WaitlistForm`, which is why it cannot be done here —
   the marketing side will not fake a client-side substitute event. Until it
   lands, marketing-host signups are recorded as `app_domain` and that is
   documented, not hidden.
3. **Optional: an `onSuccess` callback on `WaitlistForm`.** Would let the dialog
   close itself (or swap to a confirmation state) after a successful signup.
   Explicitly non-blocking — the current design keeps the dialog open with the
   form's own status message and a Close button, and forking the form is not an
   option.
4. **`PrivyAuthProvider` ships to the marketing host.** Verified in
   `app/providers.tsx`: the root `Providers` tree is `ThemeProvider` →
   `PostHogProvider` → `PrivyAuthProvider` → `QueryClientProvider`, and
   `app/layout.tsx` wraps both route groups in it. A visitor reading the blog
   downloads the Privy SDK and React Query for a page with no wallet and no
   queries. Proposed resolution: move `PrivyAuthProvider` (and probably
   `QueryClientProvider`) from the root `Providers` into
   `app/(app)/layout.tsx`, leaving `ThemeProvider` and `PostHogProvider` at the
   root. Owner: app agent, `app/layout.tsx` + `app/providers.tsx` +
   `app/(app)/layout.tsx`. Non-blocking — it is a marketing-page weight issue,
   not a correctness one, and it is entirely inside files this spec may not
   touch.
5. **There is no root `app/not-found.tsx`, so a URL matching no route gets
   Next's default 404.** Per
   `next/dist/docs/01-app/03-api-reference/03-file-conventions/not-found.md`,
   only the *root* `not-found` file handles unmatched URLs, and that same doc
   warns the default UI "follows the operating system's color scheme via
   `prefers-color-scheme` and does not read an app-level theme" — so a dark-OS
   visitor to `cantlefinance.xyz/pricing` gets a dark page on a host this design
   forces light. `app/(marketing)/not-found.tsx` cannot cover it: it only
   catches `notFound()` thrown inside the group. Proposed resolution: add
   `app/not-found.tsx` with neutral, token-only chrome that reads correctly on
   both surfaces, or set `experimental.globalNotFound` and add
   `app/global-not-found.tsx` with the theme applied inline. Owner: app agent,
   `app/not-found.tsx` (+ `next.config.ts` for the global variant).
   Non-blocking for the routes this spec ships, all of which 404 through the
   owned boundary.
6. **`FeatureArea` needs a `"marketing"` member.** `blog_post_viewed` is
   marketing content and no existing area describes it, but widening the union
   is outside the additive carve-out `PROMPT.md` §1 grants — it edits an
   existing declaration in `seeker/lib/**`, and because `lib/` is not
   prettier-ignored the widened line (83 chars vs `printWidth: 80`) makes
   `bun run format` reflow a 2-line declaration into 8. It is also the one line
   in this work that would certainly merge-conflict on `foundation`. Proposed
   resolution: the app agent appends `| "marketing"` to `FeatureArea` in
   `lib/analytics/events.ts` and lets `format` reflow it; this spec then flips
   `EVENT_AREA.blog_post_viewed` from `"system"` to `"marketing"` in a one-word
   follow-up with no call-site change. Owner: app agent,
   `lib/analytics/events.ts`. **Non-blocking** — the placeholder mapping is
   commented in place and `feature_area` is derived inside `commonProps`, so
   nothing downstream changes.
7. **`sm` is 640px, not the 600px steering states.** Verified: no
   `--breakpoint-*` in `app/globals.css` or `node_modules/shadcn/dist/tailwind.css`
   (both read in full), so Tailwind 4's default `sm: 40rem` governs and `sm:`
   fires at 640px. `.kiro/steering/design.md` and `PROMPT.md` §4 both say
   600px, and steering outranks a spec, so this is not this spec's call to
   settle. Proposed resolution, either one: add `--breakpoint-sm: 37.5rem` to
   `globals.css`'s `@theme` (owner: app agent — **note it moves every existing
   `(app)` screen too**), or amend `.kiro/steering/design.md` to say 640px
   (owner: Planner). Until one lands, this spec targets 640px and reviews at
   both 600 and 640. **Non-blocking.**

## Edge cases and deliberate omissions

- **Both route groups rendering at `/`** — handled by the atomic commit above.
- **Stale year in the footer** — avoided by rendering no year, because the page
  is prerendered.
- **Locale-dependent dates** — avoided by `formatPostDate`'s literal month
  table instead of `Intl`/`toLocaleDateString`, so there is no server/client
  mismatch and no ICU dependency.
- **A long ticker name widening the grid** — `min-w-0` + `truncate`.
- **A post slug colliding with a future top-level route** — all post routes live
  under `/blog/`, so the only reserved namespace is `/blog`.
- **An unknown slug** — `notFound()` in the page body, landing on
  `app/(marketing)/not-found.tsx`, identically in dev and production.
  `dynamicParams = false` was removed because it made those two differ and left
  the branded 404 dead in production.
- **A URL matching no route at all** — not covered here; needs root
  `app/not-found.tsx`, which is request 5.
- **`(marketing)/error.tsx`** — not created. Every input to every marketing
  component is a module-scope literal, so a render-time throw is a bug rather
  than a data condition; it falls through to Next's default error boundary and
  is listed as such in the error table instead of being silently omitted.
- **`twitter-image`** — not created, and no longer on a guess. Next 16.3.4's
  `postProcessMetadata()` auto-fills `twitter.images` from `openGraph.images`,
  which `mergeStaticMetadata()` has already populated from the
  `opengraph-image` file. Mechanism and the two "must not declare `images`"
  rules are in "Why there is no `twitter-image.tsx`"; the build check that
  proves it fired is in "Testing".
- **`robots.ts` / `sitemap.ts`** — out of scope; not in the brief. Both would be
  additive files inside `(marketing)/` later, no restructuring needed.
- **Per-post OG images** — out of scope. The group-level card covers every
  marketing route, including posts, **provided no segment below the layout
  declares `openGraph`** — the rule under "Why the layout's `openGraph` object
  is this sparse". Adding `blog/[slug]/opengraph-image.tsx` later is additive,
  the Next 16 docs show the `params`-aware form, and it is also what would
  bring back `og:type=article` on posts.
- **No animation on either dialog** — stated above; keeps `keepMounted` and
  reduced-motion handling out of scope.
- **A swipeable `@base-ui/react/drawer` mobile nav** — rejected, not
  unavailable. The package ships `drawer` and it needs no new dependency; its
  positioning and swipe contract is arbitrary-value-only CSS, which this spec's
  Enforcement grep forbids. A `Dialog`-backed menu gets the same navigation with
  semantic utilities — see "Mobile nav".
- **No app-host link in the footer.** A `<Link href="/waitlist">` from the
  marketing host would make the client-side RSC navigation request hit
  `proxy.ts`'s cross-origin 307, which is a fragile path; a plain
  `<a href="/waitlist">` risks tripping `@next/next/no-html-link-for-pages`.
  Since the app is waitlist-only pre-launch, the link earns nothing, so it is
  omitted and the whole failure class disappears. Revisit when the comparison
  table ships on the app host.

## Resolved in this pass

The previous draft carried nine open questions. Eight are now closed against
the repo or Next 16.3.4's own source, and the ninth is a user preference that
no amount of reading can settle, so it ships as a locked decision instead.

| Was open | Now | Evidence |
|---|---|---|
| `sm` = 600px or 640px? | **Target 640px, and escalate the conflict as request 7** rather than reinterpreting the steering line. Reviews cover both widths, so the resolution landing either way changes nothing in this spec. | `app/globals.css` and `node_modules/shadcn/dist/tailwind.css` both read in full — no `--breakpoint-*` in either, so Tailwind 4's `sm: 40rem` governs |
| `metadataBase` hardcoded — acceptable? | **Yes, hardcoded.** Reading `VERCEL_URL` was considered and rejected. | `lib/env/schema.ts` has no site-URL var and `lib/env/**` is off-limits; a canonical must not vary by deployment |
| Does `twitter:image` fall back to `opengraph-image`? | **Yes.** No `twitter-image.tsx`; two "must not declare `images`" rules instead, plus a build-output check. | `next/dist/lib/metadata/resolve-metadata.js` — `mergeStaticMetadata()` then `postProcessMetadata()` (line 619) |
| Is a hand-typed `readingMinutes` acceptable? | **Dropped.** The field is gone from `BlogPostMeta`, the index, the post header, and the tests. | nothing can verify it, and "no invented numbers" is a hard rule |
| Brand mark geometry | **Locked as specified** — build it, don't re-deliberate. Flagged in the handoff as the user's to swap. | nothing to match: `public/` holds only `logos/` + `.gitkeep`, no `public/brand/`, no mark in any steering doc |
| Base UI part nesting | **Confirmed structurally.** Only the visual centring is left for the browser. | `DialogViewport.mjs`, `DialogPopup.mjs`, `DialogRoot.d.ts`, `index.parts.d.ts` read in the installed 1.8.0 |
| `app/(marketing)/` is prettier-ignored | **Accepted constraint**, with the coverage table and the hand-style checklist under "Testing". | `.prettierignore` read in full; `public` is ignored too, and `format` only globs `.ts/.tsx/.mts` |
| No `requirements.md` | **Requirement source named** in the header of this document. | spec directory holds `PROMPT.md` and `design.md` only |
| Missing logo for a future ticker | **No guard here** — the pairing belongs to the `add-xstock-or-market` skill. All ten current PNGs verified present. | skill step 3: "Every `LaunchTicker` must have a matching logo file — the UI has no other fallback for the foundation phase" |

Nothing in this design is waiting on an answer. The seven items under "Requests
for the app agent and the Planner" are about files this spec may not touch, and
all seven are non-blocking — the work ships correctly without any of them.

## Responses to the design review — round 2

Review: `design-review.md` / `design-review.json`, verdict
`CHANGES_REQUESTED`, **1 HIGH, 6 MEDIUM, 10 NIT**. All seventeen findings are
addressed below. Nothing is backlogged and nothing is dismissed.

| # | Sev | Resolution |
|---|---|---|
| 1 | HIGH | **Fixed, both halves.** (a) `TextLink` is now a transparent wrapper: `type TextLinkProps = React.ComponentProps<typeof Link>`, `className` destructured out and merged through `cn`, everything else spread onto the `<Link>`. (b) The link-wrapping `Dialog.Close`s are gone: `mobile-nav.tsx` becomes the one **controlled** `Dialog.Root` in the spec (`open`/`onOpenChange` + `useState`), and each nav link closes the menu from its own `onClick` while staying a real `<a>`. `nativeButton` is dropped entirely; the trailing `Dialog.Close` around the owned `Button` keeps the default. (c) Added as a **general rule** under "The remaining primitives" and as **invariant 11**: any component handed to a Base UI `render` prop must spread its remaining props and forward `ref`. Both defects re-verified in the installed source — `useRenderElement.mjs:141` `cloneElement(render, mergedProps)`, and `useButton.mjs:177-181` `isNativeButton ? { type: 'button' } : { role: 'button' }`. The manual check now explicitly asks whether page scroll is *unlocked* after an anchor jump, since that is the symptom the Done_Gate cannot see. |
| 2 | MED | **Fixed, option (a).** `FeatureArea` is **not touched.** Only the two `EventMap` keys and two `EVENT_AREA` entries land; `blog_post_viewed` maps to the existing `"system"` area with a comment naming it a placeholder, and the union change is **request 6**. The carve-out wording is narrowed to what `PROMPT.md` §1 supports — "new `EventMap` keys and new `EVENT_AREA` entries only; no edit to an existing type declaration" — and both reasons the extension failed are recorded: it was the one line guaranteed to merge-conflict, and `lib/` is not prettier-ignored so the 83-character line reflows 2 lines into 8. Options (b) and (c) are named with why each was rejected. New subsection: "Why `FeatureArea` is left alone". |
| 3 | MED | **Fixed structurally.** `components/marketing/num.tsx` added to the file tree and the signature list, re-exported from the prose barrel. The numerals bullet is no longer an enumeration: *every rendered numeral goes through `<Num>`, including inside prose*. Block 5's summary line and `two-protocols-two-rate-bases.tsx`'s derived counts both say `<Num>` explicitly. New **invariant 10** pins numeral styling to exactly three files — `num.tsx`, `post-date.tsx`, `what-we-compare.tsx` — with the reason each of the latter two is an exception. |
| 4 | MED | **Fixed by removing the contradiction.** The bullet now reads: layout rhythm is the 8px scale (`p-2/4/6/8`, `gap-2/4/6/8`, `py-16`, `py-24`, `h-14`, `scroll-mt-16`); **one half-step, `py-1`, is permitted and only for a chip's vertical padding**, where it yields a 24px box; nothing else below 8px is used. `p-5`, `gap-3`, `py-0.5` named as unused. `components/ui/button.tsx` (`gap-1.5`, `px-2.5`) and `components/waitlist-form.tsx` (`gap-3`, `px-3`) declared read-only and **out of scope for the rule**, so the dialog's internal 12px is neither a defect nor a precedent. |
| 5 | MED | **Fixed, all three problems, in the one command.** `content/blog` added to the scope. `/usr/bin/grep` by absolute path, because `grep` is aliased to `rg` in this shell (reproduced: `type grep` → "grep is an alias for rg") and `rg` rejects `-E` with `--include`, so a failed gate read as a passing one. Hex pattern anchored to `#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?\b` with an `href="#` filter, killing the `#faq`/`#fade` false positive. Arbitrary-value half tightened to `[a-z](-\|:)\[` so it catches `supports-[…]` and `data-ending-style:[…]` without matching TypeScript brackets. Each of the four properties is annotated with the failure it prevents. Invariant 3 and the Done_Gate still point at the single copy. |
| 6 | MED | **Fixed, and the false claim withdrawn.** Both Viewports get `overflow-y-auto`; the waitlist one becomes `fixed inset-0 flex items-start justify-center overflow-y-auto p-4 sm:items-center`, so a tall form grows downward into scrollable space below `sm` and centres above it. The mobile nav gets the same minus `sm:items-center`. The "scrollable container for free" sentence is replaced with the verified facts from `DialogViewport.mjs` (only `role="presentation"`, `hidden`, `pointerEvents`) and its d.ts wording ("*can be* made scrollable"). The manual check is now specific: a 400px-tall viewport with the popup's title reachable. |
| 7 | MED | **Escalated, framing withdrawn.** The "read the steering line as a note about the source grid" reading is removed and replaced with: this is a steering conflict, steering outranks a spec, and it is **request 7** — either `--breakpoint-sm: 37.5rem` in `globals.css`'s `@theme` (app agent, with the warning that it moves every existing `(app)` screen) or amending `.kiro/steering/design.md` to 640px (Planner). Behaviour is unchanged: target 640px, review at 600 and 640, non-blocking. The "Resolved in this pass" row is rewritten to match. |
| 8 | NIT | **Fixed.** `site-header.tsx`'s inner bar is pinned to `mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4 sm:px-6`. 56px + 1px border = 57px, which `scroll-mt-16` (64px) clears with 7px to spare, and the `py-4`-around-`h-8` failure (65px, 1px of clipping) is named so the reason for `h-14` over padding is on the page. The 56/57/64 trio is stated in both places that depend on it. |
| 9 | NIT | **Fixed.** `not-found.md`'s sentence is quoted next to the assertion — "Next.js will return a `200` HTTP status code for streamed responses, and `404` for non-streamed responses" — with the non-streaming mechanism spelled out. The 404 check is split: rendered chrome is the hard half, the status is soft, and a `200` in production is to be recorded in the handoff, not engineered around. |
| 10 | NIT | **Fixed.** Both posts' `meta` objects are written out in full: slugs, titles, one-sentence descriptions, and `date: "2026-10-07"` / `"2026-10-08"`. The one-day gap is called out as deliberate so the strict newest-first ordering test means something. |
| 11 | NIT | **Fixed by zero-padding.** `formatPostDate("2026-10-07") === "07 Oct 2026"` — the day is left padded exactly as it arrives in the ISO string, so no digit-stripping branch exists. The reasoning is stated (`tabular-nums` equalises figures, not digit counts) and a second test case, `"2026-10-17" → "17 Oct 2026"`, pins the pair to equal width. |
| 12 | NIT | **Fixed.** The unknown-slug branch returns `{ title: "Post not found", alternates: { canonical: null } }`, with the mechanism noted: `generateMetadata` still runs, `alternates` is replaced per segment, so a bare `title` would ship `canonical: "/"` on a 404. Added as a row in the per-page override table. |
| 13 | NIT | **Fixed as a handoff item, not an edit.** The handoff's required-notes list now carries a request to the **Planner** to add the one-line exception to `.kiro/steering/marketing-app-split.md`, with the reason (steering outranks a spec, so `AGENTS.md` and `marketing-app-split.md` saying the opposite means every future agent re-litigates it) and an explicit note that steering is not this spec's to edit either. |
| 14 | NIT | **Fixed.** Reworded to "No *figure* on this site is invented — every rate, ratio, LTV, liquidation threshold, and liquidity value is either registry-derived or an honest empty state. Ordinals and dates are not figures," with the how-it-works numerals and post dates named as the ordinals in question. |
| 15 | NIT | **Fixed with an error-table row**, and the gap narrowed further than the review had it: `XStockCategory` is a **closed** union (`"stocks" | "indices"`) and `XSTOCK_CATEGORIES` is typed `id: XStockCategory` and lists both, so the case is unreachable until someone widens the union without adding the display row. The row records the degraded behaviour (silent omission, no error) and assigns sync to the `add-xstock-or-market` skill. The "Other" group from the set difference was considered and **rejected** — an unlabelled bucket on a marketing page is the wrong guard for a two-line mistake in a file this spec doesn't own. |
| 16 | NIT | **Fixed.** A paragraph in "Waitlist dialog" states that `waitlist-band.tsx` **is** the footer-area CTA: it sits directly above the footer, a second trigger eight pixels below it would compete for the same scroll position and split one intent across two trigger values, and the user's requirement was that the button be in the navbar — which block 1 satisfies at every width. |
| 17 | NIT | **Fixed, split by whether a crawler reads it.** Both `metadata.description` values are pinned verbatim: the layout's and `/blog`'s. Post descriptions come from the `meta` objects pinned in finding 10. The `Dialog.Description` is left open with an explicit in-code note that copy is the executor's call there, since it is in-product text on a surface nothing indexes. |

Two places this revision went past the review's suggestion, both because the
suggestion stopped short rather than being wrong: finding 1 needed the
`TextLink` fix **and** the controlled-Root fix (either alone leaves the menu
broken — a transparent `TextLink` inside `Dialog.Close` would still carry
`role="button"`), and finding 15's "Other" group was declined in favour of the
error-table row after checking that the union is closed, which makes the live
risk nil.

## Responses to the design review — round 1

The first review raised 20 findings (1 HIGH, 9 MEDIUM, 10 NIT), all addressed
in the previous revision. Kept for traceability; the detail behind each fix is
in the section it changed.

| # | Sev | Resolution |
|---|---|---|
| 1 | HIGH | **Fixed, option (a), extended.** `blog/[slug]/generateMetadata` no longer declares `openGraph` at all, and the layout's `openGraph` is trimmed to `type` + `siteName` — no `title`, `description`, `url`, or `images` — so `postProcessMetadata`'s `inheritFromMetadata` fills `og:title`/`og:description` per page instead of freezing them at the layout's values. The review's sketch kept those keys, which would have shipped every post under the site default title; I verified `inheritFromMetadata` (`resolve-metadata.js:602-611`) and `resolveOpenGraph`'s `resolved.url = … : null` to settle it. Accepted cost (`og:type=website`, no `article:published_time`) is stated, with option (b) named as the way back. Build check now covers `/` **and** a post, asserts a URL prefix rather than an exact string, and also asserts `og:title` is the post title. New section: "Why the layout's `openGraph` object is this sparse". |
| 2 | MED | **Fixed.** The exact grep lives once, in Enforcement, with `grep -v 'app/(marketing)/opengraph-image.tsx'` in the pipeline. Invariant 3 and the Done_Gate both point at it and explicitly do not restate it. |
| 3 | MED | **Fixed, and further than asked.** `dynamicParams = false` is **dropped**, so `notFound()` fires in production too and the branded 404 is live on both surfaces rather than dev-only. `app/(marketing)/not-found.tsx` added; `blog/[slug]/not-found.tsx` dropped (one boundary covers both cases — stated, with the reason). The unmatched-URL gap needs root `app/not-found.tsx`, which is outside ownership, so it is request 5 plus an error-table row rather than a silent hole. |
| 4 | MED | **Fixed.** `WaitlistTrigger = "nav" \| "hero" \| "closing_band" \| "blog_post"`. Four call sites, in a table mapping each file to its value and size. `site-footer.tsx` renders no trigger, said explicitly. |
| 5 | MED | **Premise withdrawn, and the nav is built.** The "`components/ui/` cannot be added to" reasoning was false and is marked as such. `components/marketing/mobile-nav.tsx` is specified in full. It uses `Dialog`, not `Drawer`: the Drawer's own documented Tailwind usage is built from `-[` arbitrary values (`[transform:translateX(var(--drawer-swipe-movement-x))]`, `w-[calc(…)]`, `supports-[…]`) that Enforcement forbids, and there is no utility equivalent for its swipe variable. That is the honest constraint, and it is recorded in the omissions list too. |
| 6 | MED | **Fixed.** `scroll-mt-16` is in `Section`'s rendered markup, with the 64px derivation stated once so it is not re-derived. Prose `H2` carries it too. |
| 7 | MED | **Fixed.** A full element→class→px table. `h1` is `text-4xl sm:text-6xl`; prose `H2` is `text-xl` (20); prose `H3` is `text-base font-medium` (16); `text-5xl` is called out as off-scale and unused. Blog `h1`s pinned at `text-3xl sm:text-4xl`. |
| 8 | MED | **Fixed by correcting the values**, per the review's preferred option: `card.tsx` → `p-6`, ticker grid → `gap-4`, `chip.tsx` → `px-2 py-1`. No sub-8px value is sanctioned; the contract now names the rejected classes so the contradiction cannot reappear. |
| 9 | MED | **Fixed.** `SectionProps` given, with the heading id **derived** as `` `${id}-title` `` and the full rendered markup shown. `useId` ruled out with a reason. |
| 10 | MED | **Fixed.** `TextLink` resolved to `next/link` only, with the external-link rule that keeps `no-html-link-for-pages` quiet. Signatures added for `Card`, `Chip`, `TextLink`, `CantleLogo`, `PostCard`, `PostDate`, and the prose leaves. |
| 11 | NIT | Fixed: the section heading is "7 blocks" and the layout/page split is stated before the list. |
| 12 | NIT | Fixed: `<WaitlistDialog trigger="hero" size="lg" />`, and the size column in the call-site table. |
| 13 | NIT | Fixed: "last **of the landing-page work**; the blog follows in commit 4." |
| 14 | NIT | Fixed: the `PROMPT.md` §1 deliverable 3 deviation is named under "Brand assets" and added to the handoff's required notes. |
| 15 | NIT | Fixed: the override is cited to `PROMPT.md` §1 "Files you own", §2's boundary map, and §1 "Analytics". The user's two corrections are explicitly identified as content changes, not the source of the carve-out. |
| 16 | NIT | Fixed: `expect(post.meta.slug).toMatch(/^[a-z0-9-]+$/)` added, with a note that it is what turns the "Input validation" charset claim from asserted into enforced. |
| 17 | NIT | Fixed by the explicit row: render-time throw → Next's default error boundary, no `(marketing)/error.tsx`, with the module-scope-literal justification. Also in the omissions list. |
| 18 | NIT | Fixed: `<span aria-hidden>—</span><span className="sr-only">Live at launch</span>`, written out as the cell's exact contents. |
| 19 | NIT | Fixed by documenting it: dev-only double-count under Strict Mode, production fires once. No `useRef` latch — stated, with the reason. |
| 20 | NIT | Fixed: the carve-out is reworded to "new `EventMap` keys, new `EVENT_AREA` entries, and additive widening of an existing union; never change or remove an existing member", and the `FeatureArea` merge-conflict risk is on the handoff's required-notes list. |

Round 1's two over-deliveries, for the record: finding 1 (the layout's
`openGraph` needed `title`/`description`/`url` removed as well, or posts would
have shared under the wrong title) and finding 3 (dropping `dynamicParams`
makes the branded 404 real in production, which the review's reword would only
have documented as absent).

Round 2 superseded two of round 1's resolutions, both named in the round-2
table: round 1's finding 20 (the `FeatureArea` widening carve-out) is reversed
by round-2 finding 2, and round 1's finding 5 (the mobile nav's link-wrapping
`Dialog.Close`s) is reversed by round-2 finding 1. Where the two tables
disagree, **round 2 is current.**
