# Design review — `cantle-marketing-site` (round 3)

Reviewed: `.kiro/specs/cantle-marketing-site/design.md` (2184 lines).
Reviewed fresh, without the context that produced it.

Verdict: **CHANGES_REQUESTED** — 1 HIGH, 6 MEDIUM, 12 NIT.

This is a strong document. Every Next 16 / Base UI / metadata-resolver claim I
spot-checked against the installed source held up, including the two that the
previous rounds got wrong (the single-segment `openGraph` rule and the
`FeatureArea` reflow). The findings below are what is left: one live
precedence conflict, a handful of gates that contradict the design's own
markup, and three surfaces that are pinned to the pixel in one section and
left blank in another.

The high-risk gate list in the task brief is otherwise clean — see
"Verified Assumptions" for item-by-item results.

---

## Findings

### 1. HIGH — The ownership carve-out is asserted, not landed, and the design contradicts itself on precedence

**Where:** "Ownership note" (lines ~20–60) vs the Handoff's Planner request
(~line 1600) and request 7 (~line 1760).

Two always-included steering documents forbid, verbatim, the first thing this
spec does:

- `seeker/AGENTS.md`, "User-owned files": *"Never create, edit, delete,
  reformat, stage, or revert `app/(marketing)/**` (landing page, blog),
  `app/globals.css`, or brand assets (… `public/brand/**`)."*
- `.kiro/steering/marketing-app-split.md`: *"`app/(marketing)/**`: … Don't
  create the folder either; the user does."* and *"'Never touch' means no
  create, edit, rename, delete, or reformat."*

The design resolves this in favour of `PROMPT.md` §1/§2 — and the citation is
accurate, I checked both sections. But in the same document it twice states
the opposite precedence rule:

- Handoff item: *"`PROMPT.md` §1 and §2 are a sound basis for the carve-out,
  but `AGENTS.md` and `marketing-app-split.md` still say the opposite and
  **steering formally outranks a spec** … **This is a handoff item, not an
  edit**."*
- Request 7: *"steering outranks a spec, so this is not this spec's call to
  settle."*

So the design applies "steering wins" to a breakpoint and "the spec wins" to
whether it may create the files at all, and schedules the steering amendment
*after* the work it authorises. Operationally this bites: an Executor loads
`seeker/AGENTS.md` and the matched Steering_Docs **before** the Task_Card
(`agent-workflow.md`, "Executor read order"), so it reads a hard prohibition
on `public/brand/**` before it reads the carve-out — and `agent-workflow.md`
tells it to file a blocker rather than expand scope. Commit 2
(`public/brand/*.svg`) is the first thing that trips it.

**Fix — make the amendment a prerequisite, not a trailing note.** Add a
Wave-0 step, owned by the Planner, that lands both edits before commit 1:

```md
<!-- .kiro/steering/marketing-app-split.md, under "User-owned paths" -->
**Exception (active):** the `cantle-marketing-site` spec owns
`app/(marketing)/**`, `components/marketing/**`, `content/**`, and
`public/brand/**` for the duration of that spec, per its `PROMPT.md` §1
"Files you own" and §2 boundary map. `app/globals.css`, `app/layout.tsx`, and
the root-level brand files (`app/favicon.ico`, `app/icon.*`,
`app/apple-icon.*`, `app/opengraph-image.*`, `app/twitter-image.*`) stay
user-owned.
```

and the mirror line in `seeker/AGENTS.md` "User-owned files". Then state one
precedence rule in the design's header and apply it consistently: *"Steering
outranks `PROMPT.md`; where they conflict the Planner amends steering before
the affected work starts."* That also disposes of the inconsistency, because
the breakpoint question stops being a precedence question (see NIT 15).

---

### 2. MEDIUM — Invariant 4's gate is falsified by the design's own block-5 copy

**Where:** "Invariants" item 4 vs landing block 5.

Invariant 4: *"Checked by a grep: the string `"Kamino only"` appears exactly
once, and no ticker symbol is hardcoded in `components/marketing/`."*

Block 5 specifies two occurrences in the same file:

1. `<Chip variant="accent">Kamino only</Chip>` when `isKaminoOnly(x)`.
2. the derived summary line — *"`<Num>{XSTOCKS.length}</Num>` xStocks at
   launch, `<Num>{kaminoOnlyCount}</Num>` **on Kamino only**."*

`"Kamino only"` is a substring of "on Kamino only.", so the grep returns two
hits and the gate fails on a correct implementation. An executor will then
either weaken the invariant or silently drop the summary line — and the
invariant is the thing standing between the grid and a hardcoded second list.

**Fix — change the copy, keep the gate.** Make the summary line read:

> `<Num>{XSTOCKS.length}</Num>` xStocks at launch,
> `<Num>{kaminoOnlyCount}</Num>` of them on Kamino alone.

and restate invariant 4 so it is runnable:

```bash
# run from seeker/ — must print exactly 1
/usr/bin/grep -rosc 'Kamino only' --include='*.tsx' components/marketing | wc -l
```

(or keep the prose check but say "the *tag* string `>Kamino only<`").

---

### 3. MEDIUM — `size="sm"` on the two `Dialog.Close` buttons imports an off-scale type size and an arbitrary-value radius

**Where:** "Waitlist dialog" and "Mobile nav" —
`<Dialog.Close render={<Button variant="outline" size="sm">Close</Button>} />`
in both; "The locked-theme contract" → Radius and Type scale.

I read `components/ui/button.tsx`. The `sm` size variant is:

```
sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] …"
```

So the Close buttons render at **12.8px** — which is not on the locked scale
(60/36/30/20/18/16/14/12) and is below the 12px floor — behind a
`rounded-[…]` arbitrary value, against a contract that says *"Radius from
`--radius` only … Never `rounded-[Npx]`"* and *"Type scale — exact classes,
no '-ish'"*.

The design does carve out `components/ui/button.tsx`, but **only for
spacing**: *"Values inside `components/ui/button.tsx` and
`components/waitlist-form.tsx` are read-only and out of scope for **this
rule**"* — the rule in question being the 8px spacing bullet. Radius and type
scale get no such exemption, and the design explicitly lists `xs`/`sm` among
the available sizes without noting what they carry.

Only `xs`, `sm`, `icon-xs`, `icon-sm` are affected; `default`, `lg`, and
`icon` all inherit the base cva's `rounded-lg` and `text-sm`.

**Fix — pick one, and write it down:**

- (a) preferred: use `size="default"` for both `Dialog.Close` buttons
  (`h-8`, `text-sm`, `rounded-lg` — fully on scale), and add a line to
  "Component sourcing": *"Only `default`, `lg`, and `icon` are used.
  `xs`/`sm`/`icon-xs`/`icon-sm` carry `text-[0.8rem]` and
  `rounded-[min(var(--radius-md),Npx)]`, which are off the locked type scale
  and arbitrary-value radii."*
- (b) keep `size="sm"` and widen the primitive exemption explicitly to
  *"spacing, radius, and type scale inside `components/ui/**`"*.

---

### 4. MEDIUM — `Section` cannot express blocks 2, 6, or 7, and no container contract is given for them

**Where:** "`section.tsx` — the shared shell" vs landing blocks 2, 6, 7.

`SectionProps` is `{ id: string; heading: string; eyebrow?: string; children }`
and the rendered markup hard-codes `<h2 id={`${id}-title`}>`. That works for
blocks 3, 4, 5. It cannot render:

- **Block 2 (hero)** — needs `<h1>`, has no nav anchor, so both required
  props are wrong for it.
- **Block 6 (waitlist band)** — "a closing CTA on `bg-card`", i.e. a
  full-bleed surface with a constrained inner container; `Section` paints no
  background and takes no `className`.
- **Block 7 (footer)** — content is listed; no container, border, or padding
  is specified at all.

Everything else in this design is pinned to the pixel — block 1's bar is
`mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4 sm:px-6`
with a 56/57/64 derivation — so leaving the hero, the band, and the footer
without a container contract means three hand-rolled copies of
`mx-auto w-full max-w-6xl px-4 sm:px-6` and three independently chosen
vertical rhythms, in files that `format:check` does not cover
(`app/(marketing)/` is prettier-ignored; `components/marketing/` is not, but
Prettier does not invent missing classes).

**Fix — add one primitive and widen `Section` by one prop:**

```tsx
// section.tsx
interface SectionProps {
  /** Anchor target and heading-id stem. Omit for a section with no nav anchor. */
  id?: string
  heading: string
  /** "h1" only for the hero; everything else stays "h2". */
  as?: "h1" | "h2"
  eyebrow?: string
  /** Surface override, e.g. "bg-card" for the closing band. */
  className?: string
  children: React.ReactNode
}
```

rendering `<section id={id} aria-labelledby={id ? `${id}-title` : undefined}
className={cn("scroll-mt-16 py-16 sm:py-24", className)}>` with the inner
`<div className="mx-auto w-full max-w-6xl px-4 sm:px-6">` unchanged, and the
heading tag from `as` (default `"h2"`, classes from the existing type table:
`h1` → `text-4xl sm:text-6xl`, `h2` → `text-3xl`). Then pin the footer:
`<footer className="border-t border-border py-16">` with the same inner
container.

---

### 5. MEDIUM — Link treatment is specified for inline prose and nowhere else

**Where:** "The remaining primitives" (`TextLink`), block 1 (header nav),
block 7 (footer links), "Routes" (`PostCard`), "Accessibility and responsive
bars".

`TextLink` is fully specified, including its focus-ring contract, and the a11y
section asserts: *"Inline links go through `text-link.tsx`, which carries
`rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50` so
focus is visible on text links, **not just buttons**."*

But three sets of links are named without a component:

- block 1's centre nav (`#how-it-works`, `#what-we-compare`,
  `#supported-xstocks`, `/blog`) and the logo link (`<Link href="/">`);
- block 7's footer anchors and `/blog` link;
- `PostCard`'s "title as a `<Link>` to `/blog/${meta.slug}`".

If they use `TextLink` they inherit `underline underline-offset-4`, which is
wrong for a nav bar and for a card title. If they use bare `next/link` they
inherit **no focus-visible ring at all** — `globals.css`'s base layer only
sets `outline-ring/50` via `*`, which is the default outline colour, not a
`focus-visible` ring — and the design's own a11y claim fails for the only
navigation the site has.

**Fix — add a second named primitive and assign every call site.** For
example:

```tsx
// components/marketing/nav-link.tsx — server. No underline; ring on focus.
type NavLinkProps = React.ComponentProps<typeof Link>

export function NavLink({ className, ...props }: NavLinkProps) {
  return (
    <Link
      {...props}
      className={cn(
        "rounded-sm text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
    />
  )
}
```

and state: header nav, mobile-nav items, footer links, and `PostCard`'s title
use `NavLink`; in-prose and in-copy links use `TextLink`. (This also removes
the `underline`-in-a-menu oddity in the `mobile-nav.tsx` snippet, which
currently shows `TextLink` for the four menu items.)

---

### 6. MEDIUM — The OG card's visible content is undefined

**Where:** "Brand assets" → OG card.

The design pins `alt`, `size`, `contentType`, the four literal hex values, the
no-`fonts`-array decision, and the Satori constraints. The markup is
`new ImageResponse(<div style={…} />, { ...size })` — a single self-closing
div with elided styles and **no children**. Nothing says what the card draws.

That is out of step with the rest of the document, which pins every other
crawler-visible string on the grounds that they are "indexed SEO surface"
(the layout `description`, `/blog`'s `description`, both posts' `meta`), and
it leaves `alt = "Cantle — borrow USDC against your xStocks"` describing text
that the markup does not contain. The 1200×630 card is the single most-shared
artifact on the site and the one file where literal hex is sanctioned, so an
executor improvising it is the least reviewable outcome available.

**Fix — pin the content and the element tree** (Satori needs `display: flex`
declared on every container with more than one child):

```tsx
// app/(marketing)/opengraph-image.tsx
// Three stacked elements on #FFFFFF, 80px padding:
//   1. accent bar     — 8px tall, 160px wide, #AA87FA
//   2. headline       — "Borrow USDC against your xStocks", 64px, #0A0A0A
//   3. subhead        — "Live borrow terms on Kamino and Jupiter Lend,
//                        side by side.", 32px, #0A0A0A at 70% opacity
// Panel #F7F7F7 is unused unless the card gains a second region; drop it
// from the hex list if so.
```

Keep the `alt` string as the headline plus product name so the two agree, and
add "the rendered PNG was eyeballed at 1200×630" to the handoff's manual list.

---

### 7. MEDIUM — Three `<nav>` landmarks, none with an accessible name

**Where:** "Accessibility and responsive bars"; blocks 1, 7; `mobile-nav.tsx`.

The design renders `<nav>` in the header (implied by block 1's centre links),
inside the mobile-nav popup (`<nav className="flex flex-col gap-4">`,
explicit), and in the footer (block 7's anchor list). A page with more than
one navigation landmark needs each one distinguished, or a screen-reader
landmark list reads "navigation, navigation, navigation". The a11y section
enumerates its contract in detail — skip link, one `<h1>`,
`section aria-labelledby`, `th scope`, `alt=""` on logos, the dialog table —
and this is the one landmark rule it omits.

**Fix:** `aria-label` on each, named once here so they can't drift:

- header: `<nav aria-label="Main">`
- mobile-nav popup: `<nav aria-label="Main">` (only one is in the a11y tree at
  a time — the header's centre nav is `hidden sm:flex` and the popup only
  exists below `sm`, so the labels may match)
- footer: `<nav aria-label="Footer">`

Add it to the a11y bullet list so it is checkable in the keyboard walkthrough.

---

### 8. NIT — `bg-popover` is used but is not in the sanctioned-utility list, and has no foreground pair

**Where:** "Waitlist dialog" (`Dialog.Popup className="… bg-popover …"`) vs
"The locked-theme contract" → Semantic Tailwind utilities.

The sanctioned list is `bg-background`, `text-foreground`,
`text-muted-foreground`, `bg-card`, `bg-muted`, `bg-primary`, `bg-accent`,
`text-accent-foreground`, `border-border`, `ring-ring`, `text-destructive`.
`bg-popover` is a real token (`--popover: oklch(1 0 0)` in `:root`, mapped to
`--color-popover`), so it compiles — it just isn't on the list, and it is used
without `text-popover-foreground`.

**Fix:** add `bg-popover` / `text-popover-foreground` to the list, and write
the popup as `bg-popover text-popover-foreground`. (On the light surface
`--popover-foreground` equals `--foreground`, so this is a correctness-by-
construction change, not a visual one.)

---

### 9. NIT — `Dialog.Popup` has no internal layout or rhythm

**Where:** "Waitlist dialog" and "Mobile nav" popup markup.

`Dialog.Popup` is `w-full max-w-sm rounded-lg border border-border bg-popover
p-6` and its four children (Title, Description, `WaitlistForm`, Close) are
block-stacked with no gap. The mobile nav's popup has the same shape with
Title, `<nav>`, Close. Given the spacing bullet names the exact permitted
steps, the one place it matters most is undefined.

**Fix:** `flex flex-col gap-4` on both popups (16px, on scale), and say where
Close sits — e.g. `<Dialog.Close render={<Button variant="outline">Close</Button>} />`
inside a `flex justify-end` row, which also reads better than a full-width
button under the form.

---

### 10. NIT — The Enforcement grep does not catch what the design says it catches

**Where:** "The locked-theme contract" → Enforcement, point 4 and the
paragraph after it.

The design claims: *"the bracket half rejects every arbitrary bracket, not
only arbitrary colours — arbitrary variants like `has-data-[…]` and
`[&_svg]:…` match too."*

`[a-z](-|:)\[` requires a lowercase letter immediately before a `-` or `:`
and then `[`. `has-data-[` matches. **`[&_svg]:` does not** — there is no
`-[` or `:[` in it. The components/ui hit the design reports was a line-level
coincidence: `button.tsx`'s base cva string carries `has-data-[…]` and
`[&_svg]:…` on the same line, so grep printed the line for the former.

I reproduced the pattern against a fixture: `#AA87FA` and `bg-[#fff]` match;
`href="#faq"` and `href="#fade"` do not (confirming the `\b` anchor behaves
on `/usr/bin/grep`, which is BSD grep here); a bare `[&_svg]:size-4` on its
own line does not match.

**Fix:** either accept the narrower scope and delete the "every arbitrary
bracket" sentence, or widen the alternation to
`([a-z](-|:)\[|^\s*\[&)` and say what it now covers. Nothing in this design
specifies a `[&_…]` variant, so the narrower form has no false negative on
its own tree — the sentence is just wrong.

---

### 11. NIT — Four invariants claim a grep check without giving one

**Where:** "Invariants" items 2, 4, 9, 10.

Invariant 3 is exemplary: one exact command, stated once, with the four
properties that make it work. Items 2, 4, 9, and 10 say "checked by a grep"
and give no command. Item 10's is not expressible as one: *"`font-mono`
paired with a numeric expression must not appear outside those three"* — a
grep cannot see "a numeric expression".

**Fix:** give the three runnable ones a command (invariant 2:
`/usr/bin/grep -rn '<form' --include='*.tsx' 'app/(marketing)' components/marketing`
→ must print nothing; invariant 9:
`/usr/bin/grep -rn 'openGraph' --include='*.tsx' 'app/(marketing)'` → must
print exactly one line; invariant 4 per finding 2), and restate invariant 10
as what it actually is: *"`font-mono` must not appear in
`components/marketing/` or `content/` outside `num.tsx`, `post-date.tsx`, and
`what-we-compare.tsx`"*, which **is** greppable —
`/usr/bin/grep -rln 'font-mono' --include='*.tsx' components/marketing content/blog`
must list exactly those three paths.

---

### 12. NIT — The how-it-works `<ol>` will double-number

**Where:** landing block 3 and the `<Num>` rule.

Block 3 is "An `<ol>` of three steps" with "Step numerals
`font-mono tabular-nums`", and the `<Num>` bullet lists "the how-it-works step
numerals" as in scope for `<Num>`. An `<ol>` renders its own markers, so an
explicit `<Num>1</Num>` inside each `<li>` shows "1. 1".

**Fix:** keep the `<ol>` for semantics and suppress the marker:
`<ol className="grid list-none gap-6 sm:grid-cols-3">`, with each `<li>`
opening `<Num>1</Num>` (and 2, 3). Say so in block 3.

---

### 13. NIT — `font-heading` appears on exactly one element

**Where:** `Dialog.Title className="font-heading text-xl"`; the type-scale
table; "`font-heading` is safe to use".

`--font-heading: var(--font-sans)` so the class is a no-op today, which the
design says. But applying it to the dialog title and to no `<h1>` or `<h2>`
anywhere means a future display-face swap lands on one modal heading.

**Fix:** either drop it from `Dialog.Title`, or add `font-heading` to the
`<h1>` and `Section`'s `<h2>` rows of the type table so the swap is uniform.
Pick one and state it.

---

### 14. NIT — Some copy is pinned, some is silently elided

**Where:** `/blog` index `<h1>` ("Renders an `<h1 className="text-3xl
sm:text-4xl">`" — no text), block 6's "one line of copy", block 7's
"one-line tagline", `(marketing)/not-found.tsx`'s "one line of copy",
`Dialog.Description`'s `…`.

The design is explicit that `Dialog.Description` is the executor's call "since
it is in-product copy on a surface nothing indexes". Four other strings are
elided with no such note, two of which (`/blog`'s `<h1>`, the 404 copy) are
crawler-visible.

**Fix:** one short list — *"Executor's call: `Dialog.Description`, block 6's
supporting line, the footer tagline, the 404 line. Pinned: everything in the
Metadata tables, both posts' `meta`, `/blog`'s `<h1>` = 'Blog'."*

---

### 15. NIT — Request 7's precedence framing is a non-sequitur

**Where:** "Breakpoint note" and request 7.

The design frames 600 vs 640 as *"a steering conflict … steering outranks a
spec"*. But `.kiro/steering/design.md` and `PROMPT.md` §4 **agree** on 600px —
I read both. The disagreement is between those documents and the compiled CSS,
which defines no `--breakpoint-*` (confirmed: neither `app/globals.css` nor
`node_modules/shadcn/dist/tailwind.css` declares one, so Tailwind 4's
`sm: 40rem` governs). There is no spec-vs-steering conflict here at all.

**Fix:** reword to *"steering and `PROMPT.md` both state 600px; the compiled
CSS yields 640px. Docs-vs-implementation, so the Planner decides which one
moves."* The behaviour (target 640, review at 600 and 640, non-blocking) needs
no change. Doing this also stops finding 1's precedence rule from having a
counter-example.

---

### 16. NIT — `.kiro/steering/design.md` is stale about `app/layout.tsx`

**Where:** "The locked-theme contract" → Geist and Geist Mono.

The design says *"`app/layout.tsx` only declares the two `next/font/google`
faces"*, which is correct — I read the file; Lora and Merriweather are gone
and `globals.css` maps no serif variable. Steering still says *"Lora and
Merriweather are still wired in `app/layout.tsx` and still mapped in
`globals.css` so that file keeps working"*. The design is right and steering is
out of date, but nothing records it, so the next agent re-checks.

**Fix:** one line in the handoff's required notes, alongside the existing
Planner requests: *"`.kiro/steering/design.md`'s Typography section is stale —
Lora/Merriweather were removed from `app/layout.tsx` and are no longer mapped
in `globals.css`. Planner to amend."*

---

### 17. NIT — Both post dates are in the future relative to the spec

**Where:** "The two posts" — `date: "2026-10-07"` / `"2026-10-08"`.

`PROMPT.md` is dated 2026-10-06, so both posts publish one and two days after
the brief that commissions them. Harmless, and the one-day gap exists for a
stated reason (the strict newest-first ordering test), but a site whose
hardest rule is "no invented figures" showing a publication date that hadn't
happened yet is a small inconsistency.

**Fix:** either move both back (`2026-10-05` / `2026-10-06`, which preserves
the gap and the test) or add a line saying the dates are the intended publish
dates, not the authoring dates.

---

### 18. NIT — `text-link.tsx` is listed as a server component but ships to the client

**Where:** "Server / client split" table; `mobile-nav.tsx`.

The table says *"every `components/marketing/*` except three | server"* and
the file tree marks `text-link.tsx` "server". `mobile-nav.tsx` is
`"use client"` and imports `TextLink`, so `TextLink` is compiled into the
client bundle. Not an error — a component with no directive takes the boundary
of whoever imports it — but the claim that only three leaves are client code
is slightly off.

**Fix:** footnote the table: *"`text-link.tsx` and `card.tsx`/`chip.tsx` have
no directive; they render on the server from server parents and are bundled
client-side when imported by `mobile-nav.tsx` or `waitlist-dialog.tsx`."*

---

### 19. NIT — `justify-stretch` on the mobile-nav Viewport does nothing

**Where:** `mobile-nav.tsx` —
`Dialog.Viewport className="fixed inset-0 flex items-start justify-stretch overflow-y-auto"`.

`justify-stretch` sets `justify-content: stretch`, which has no effect on flex
items that are not auto-sized along the main axis; the Popup is already
`w-full`.

**Fix:** drop it. `fixed inset-0 flex items-start overflow-y-auto` is the
whole requirement.

---

## Verified Assumptions

Everything below I confirmed by reading the named file in this workspace, not
by trusting the design.

**Task-brief gate items**

| Gate item | Result |
|---|---|
| `/` collision procedure explicit and atomic | **Pass.** Steps 1–5 under "Routing and the `/` collision": `git rm "seeker/app/page.tsx"` + the new page staged by name in one commit (commit 3), `bun run build` green before committing, no `git add -A`. No intermediate both-files state is ever committed. Git root is the workspace root (confirmed — `git branch --show-current` runs there and returns `marketing`), so the `seeker/`-prefixed paths are right. |
| Locked theme respected | **Pass**, with finding 3 as the one leak. Semantic utilities only; `text-primary-foreground` on violet (and `Button`'s `default` variant is literally `bg-primary text-primary-foreground`); no `dark:`; radii from `--radius`; Geist/Geist Mono only with no new `next/font` import; every numeral through `<Num>` structurally (invariant 10) rather than by enumeration. |
| No "what Cantle doesn't do" section | **Pass.** Stated twice as removed and forbidden "in any form, including as a footnote or an FAQ entry". No section, no table, no list anywhere in the 7-block structure or the blog does this. The surviving scope statements are single factual sentences in the hero, footer, and one post — which is what the design says is allowed. |
| No invented numbers in the comparison table | **Pass, structurally.** `what-we-compare.tsx` "takes no numeric props at all", every cell is `<span aria-hidden>—</span><span className="sr-only">Live at launch</span>`, `<caption>` says "Nothing on this page is estimated." Invariant 5 makes it reviewable from one signature. |
| xStocks grid derives entirely from the registry | **Pass.** Iterates `XSTOCK_CATEGORIES`, filters `XSTOCKS` by `category`, tags via `isKaminoOnly(x)`; no local ticker or Kamino-only array. Verified all three exist and are shaped as described in `lib/jupiter/xstocks.ts` (`XSTOCK_CATEGORIES` is `readonly { id: XStockCategory; label: string }[]` listing both members of the closed `"stocks" \| "indices"` union, so the uncategorised-ticker row really is unreachable today). All ten PNGs present in `public/logos/`. Gate enforcement needs finding 2. |
| Waitlist dialog reuses `WaitlistForm`, single trigger component, trigger prop, a11y contract | **Pass.** `WaitlistForm` imported, never forked; I read it and confirmed every a11y property the design attributes to it (visible `<label>` via `useId`, `aria-invalid`, always-rendered `role="status" aria-live="polite"` wired through `aria-describedby`, `aria-busy` on form and button, `hidden` + `tabIndex={-1}` honeypot, semantic tokens only, client-side `waitlistRequestSchema` parse before any fetch, 200/400/else branch). One `WaitlistDialog` with `trigger: WaitlistTrigger`. **On "navbar + hero + footer":** the design puts triggers in navbar, hero, closing band, and blog-post foot, and deliberately renders none inside `<footer>` — the band sits directly above it as the bottom-of-page CTA, with the reasoning given. I read this as the gate's intent satisfied (nav + hero + bottom-of-page), not a gap, and am recording it here so the loop doesn't re-litigate it. |
| Blog: typed registry, awaited params, `notFound()`, no APY/LTV figures | **Pass.** `content/blog/index.ts` feeds both the index and `generateStaticParams`; `{ params: Promise<{ slug: string }> }` typed explicitly (and the reason the generated `PageProps` helper is avoided is sound — `tsconfig.json` reaches it only through `.next/types/**` and `.next/dev/types/**`, neither of which exists before a build, and `typecheck` is bare `tsc --noEmit`); `notFound()` in the render path as the only 404 mechanism; neither post carries a rate, ratio, LTV, or liquidation figure — the only numerals are registry-derived counts. |
| Brand assets | **Pass**, with finding 6 on the card's content. Inline SVG uses `currentColor` + `fill-primary`, no hex in the component; `public/brand/*.svg` is the one sanctioned place for `#AA87FA`/`#0A0A0A` and is unreachable by the grep (`.ts`/`.tsx` only) and by `format` (`public` is in `.prettierignore`, and the script globs `**/*.{ts,tsx,mts}`); OG via `next/og`'s file convention with inline styles and no Tailwind; `app/favicon.ico` untouched and no `app/icon.*`, `app/apple-icon.*`, `app/opengraph-image.*`, `app/twitter-image.*` created. |
| Analytics catalog-first and additive-only; no email | **Pass.** Two `EventMap` keys + two `EVENT_AREA` entries + one new exported type, all new lines; `FeatureArea` untouched. `capture`'s generic (`capture<E extends EventName>(event: E, props: EventMap[E])`) does make a missing catalog entry a typecheck error, as claimed. No email reaches any event: the dialog passes only `trigger`, and the email goes `WaitlistForm` → `/api/waitlist` → Postgres. |
| Zero new dependencies | **Pass.** Read `package.json` in full: `@base-ui/react@^1.8.0`, `@tabler/icons-react@^3.48.0`, `class-variance-authority`, `cn`, `tw-animate-css`, `fast-check` present; `@next/mdx`, `@mdx-js/*`, `@tailwindcss/typography`, jsdom, happy-dom, and `@testing-library/*` all absent — so the TSX-not-MDX, explicit-prose-components, and no-DOM-tests decisions all follow from the installed tree. |

**Individual claims re-verified against source**

- Base UI dialog parts — `dialog/index.parts.d.ts` exports exactly `Backdrop`,
  `Close`, `Description`, `Popup`, `Portal`, `Root`, `Viewport`, `Title`,
  `Trigger`, `createHandle`, `Handle`. Nesting claim correct.
- `DialogViewport.mjs` contributes **only** `role: "presentation"`,
  `hidden: !mounted`, `style.pointerEvents`, and registers itself as
  `viewportElement`. Its d.ts says "can be made scrollable". The design's
  withdrawal of the "scrollable for free" claim, and the
  `items-start … overflow-y-auto sm:items-center` fix, are both correct.
- `DialogPopup.mjs` sets `'aria-labelledby': titleElementId` and
  `'aria-describedby': descriptionElementId` from the store, resolves
  `initialFocus === undefined ? createDefaultInitialFocus(popupRef)`, passes
  `returnFocus: finalFocus`, `modal: modal !== false`,
  `restoreFocus: "popup"` to `FloatingFocusManager`. All as described.
- `DialogRoot.d.ts`: `modal` default is `true`, documented as focus trap +
  scroll lock + inert outside pointers; `'trap-focus'` leaves scroll
  unlocked; "render `<Dialog.Close>` inside `<Dialog.Popup>`" is verbatim;
  `onOpenChange` is `(open, eventDetails) => void`; the seven close reasons
  match.
- `internals/useRenderElement.mjs:141` is
  `React.cloneElement(render, mergedProps)`.
- `internals/use-button/useButton.mjs:177–181` is
  `isNativeButton ? { type: 'button' } : { role: 'button' }`. The round-2
  conclusion — that `nativeButton={false}` on a link yields
  `<a role="button">` — is correct.
- `components/ui/button.tsx` ends in
  `<ButtonPrimitive data-slot="button" className={…} {...props} />`, so
  `render={<Button …/>}` composes. Sizes: `default` `h-8`, `lg` `h-9`,
  `icon` `size-8`. Variants include `ghost` and `outline`. (See finding 3 for
  `sm`.)
- Next 16.3.4 route groups: *"Routes in different groups should not resolve
  to the same URL path … would both resolve to `/about` and cause an error."*
- `page.md`: *"A promise that resolves to … the dynamic route parameters"* and
  *"you must use `async/await` or React's `use`"*.
- `dynamicParams.md`: *"`false`: Dynamic route segments not included in
  `generateStaticParams` will return a 404."* So dropping the flag is what
  makes `notFound()` reachable in production — correct.
- `not-found.md`: *"Next.js will return a `200` HTTP status code for streamed
  responses, and `404` for non-streamed responses"*; *"used to render UI when
  the `notFound` function is thrown within a route segment"*; the root file
  *"handle[s] any unmatched URLs for your whole application"*; the default UI
  *"follows the operating system's color scheme via `prefers-color-scheme`"*.
  All four quotes are accurate, so request 5 and the soft status check are
  well-founded. `global-not-found.js` + `experimental.globalNotFound` is real.
- Metadata resolver (`next/dist/lib/metadata/resolve-metadata.js`): the
  entire chain the design rests on checks out. `mergeMetadata` iterates
  `for (const key_ in metadata)` and `case 'openGraph'` **replaces**
  `newResolvedMetadata.openGraph`, so a segment that declares nothing
  inherits the resolved value (line ~182). `mergeStaticMetadata` opens with
  `if (!staticFilesMetadata) return target` (128) and fills
  `openGraph.images` only when `!source?.openGraph?.hasOwnProperty('images')`
  (149) — and the same guard for `twitter` (138). `postProcessMetadata` runs
  `hasTwImages = Boolean(twitter?.hasOwnProperty('images') && twitter.images)`
  (627) and `if (!hasTwImages) autoFillProps.images = openGraph.images` (636)
  inside `if (openGraph)`, then `inheritFromMetadata(openGraph, metadata)` /
  `(twitter, metadata)` (658–659) fill title/description from the final merged
  metadata. So: `twitter:image` really does derive from `opengraph-image`,
  `twitter-image.tsx` really is redundant, the layout's `openGraph` really
  must exist and must not declare `images`/`title`/`description`/`url`, and no
  segment below it may declare `openGraph` at all. All three "hard rules" are
  sound.
- `alternates.canonical` accepts `null`
  (`metadata/types/alternative-urls-types.d.ts:12`), so the unknown-slug
  `canonical: null` typechecks.
- `proxy.ts` behaves exactly as described: app host → `if (pathname !== "/")
  return NextResponse.next()` then rewrite `/` → `/waitlist`; marketing host
  307s `APP_PATHS` (`["/waitlist"]`) to `APP_HOST`; everything else falls
  through; `APP_HOST` is `NEXT_PUBLIC_APP_HOSTNAME || "app.cantlefinance.xyz"`;
  matcher excludes `/ingest`, `/api`, `_next/*`, `_vercel`, and anything with
  a file extension. So request 1 (marketing routes reachable on the app host)
  is a real defect, and `/opengraph-image` does pass through `proxy()` and
  falls to `next()` on both hosts.
- Theme: `components/theme-provider.tsx` is
  `attribute="class" forcedTheme="light" enableSystem={false}`, so the
  marketing group genuinely needs no theme handling and no `dark:`.
- `app/providers.tsx` is `ThemeProvider → PostHogProvider → PrivyAuthProvider
  → QueryClientProvider` + dev-only `ReactQueryDevtools`, wrapping both route
  groups from `app/layout.tsx`. The design's refusal to claim "almost no JS",
  and request 4, are both honest.
- `app/layout.tsx` declares `Geist` + `Geist_Mono` only, bound to
  `--font-sans` / `--font-mono`. `globals.css` base layer is
  `html { @apply font-sans }` and `body { @apply bg-background
  text-foreground }`; `@theme inline` maps `--font-heading: var(--font-sans)`,
  `--radius: 10px` with `--radius-sm/md/lg` = 4/6/10px, `--spacing: 0.25rem`;
  `@utility tabular-nums` emits `tabular-nums lining-nums slashed-zero` plus
  `font-feature-settings: "tnum", "zero"`. No `--breakpoint-*` anywhere.
- Type-scale mapping is exact against Tailwind 4 defaults: `text-6xl` 60,
  `text-4xl` 36, `text-3xl` 30, `text-xl` 20, `text-lg` 18, `text-base` 16,
  `text-sm` 14, `text-xs` 12 — and `text-5xl` is indeed 48px, off-scale.
  Spacing: `h-14` 56, `scroll-mt-16` 64, `py-16` 64, `py-24` 96, `p-6` 24,
  `gap-4` 16, `py-1` 4. The 56/57/64 derivation holds.
- `.prettierignore` is exactly the eleven entries the design lists, ending in
  `app/(marketing)/`; `.prettierrc` is `semi: false`, `singleQuote: false`,
  `trailingComma: "es5"`, `tabWidth: 2`, `printWidth: 80`, `endOfLine: "lf"`,
  `tailwindFunctions: ["cn", "cva"]`. `lib/` is **not** ignored.
- The `FeatureArea` reflow claim is correct, and I reproduced it. The current
  2-line declaration is Prettier-stable (`prettier --check
  lib/analytics/events.ts` passes), and appending `| "marketing"` pushes the
  continuation line to 83 chars, which Prettier rewrites to eight lines, one
  member per line with leading `|`. So option (a) — leave `FeatureArea` alone,
  map `blog_post_viewed` to `"system"` with a comment, file request 6 — is the
  right call for an additive-only carve-out.
- The new `export type WaitlistTrigger = "nav" | "hero" | "closing_band" |
  "blog_post"` is 75 characters, so it stays one line and really is additive.
- `lib/waitlist/schema.ts`: `z.string().trim().toLowerCase().pipe(z.email()
  .max(254))`, honeypot `website` `max(200)`, `WAITLIST_API_PATH =
  "/api/waitlist"`. Matches the Input-validation table.
- `app/api/waitlist/route.ts` does hardcode
  `captureServer("waitlist_joined", { source: "app_domain" }, req)`, so
  request 2 is real.
- `lib/analytics/client.ts`: `capture` no-ops without
  `NEXT_PUBLIC_POSTHOG_KEY` and swallows its own exceptions, so no call-site
  guard is correct; `commonProps` adds `feature_area` and `app_env` last so
  callers cannot override them.
- `lib/utils.ts` is literally `export { cn } from "cn"`, and
  `components/ui/button.tsx` does import the bare `"cn"` specifier — so the
  design's "import from `@/lib/utils`, not `cn`" instruction is a real
  deviation from the one existing precedent, deliberately taken.
- `components/ui/` holds only `button.tsx`. `public/` holds only `logos/`
  (ten PNGs) and `.gitkeep`; `public/brand/` does not exist. `app/` holds
  exactly the eleven files the design lists.
- `next/og` is built in (`node_modules/next/og.d.ts`) and
  `next/dist/compiled/@vercel/og/Geist-Regular.ttf` exists.
- All eight named Tabler icons exist as
  `@tabler/icons-react/dist/esm/icons/Icon*.mjs`, including `IconMenu2`.
- `@base-ui/react` ships `drawer`, `popover`, `menu`, and `navigation-menu`
  alongside `dialog`, so the round-1 "no primitive available" premise really
  was false and the `Dialog`-over-`Drawer` choice really is a choice.
- Branch: `marketing` is checked out in this working tree; `foundation` is
  checked out in a linked worktree (so the two agents genuinely do run
  concurrently, as the design assumes).
- Enforcement grep: `/usr/bin/grep` exists and is BSD grep; `-rnE` with
  `--include` works; the `\b` anchor behaves (`#fade` and `#faq` do not
  match); `#AA87FA` and `bg-[#fff]` do match. The command runs clean — see
  NIT 10 for the one overstated claim about its reach.

## Unverified / Wrong Assumptions

1. **Wrong — "the bracket half rejects every arbitrary bracket … `[&_svg]:…`
   match too."** It does not; `[a-z](-|:)\[` has no way to match
   `[&_svg]:`. Finding 10.
2. **Wrong — invariant 4's "`"Kamino only"` appears exactly once."** The
   design's own block-5 summary line makes it twice. Finding 2.
3. **Wrong — "steering formally outranks a spec" applied to the breakpoint.**
   Steering and `PROMPT.md` agree on 600px; the conflict is with the compiled
   CSS. NIT 15. The same sentence also sits in direct tension with the
   ownership override. Finding 1.
4. **Incomplete — the `components/ui/button.tsx` exemption.** Written as
   covering spacing; the design then uses a size variant whose cost is an
   off-scale font size and an arbitrary-value radius. Finding 3.
5. **Not traced — next/og's default font.** I confirmed
   `compiled/@vercel/og/Geist-Regular.ttf` is present, which is strong
   evidence, but I did not follow the `ImageResponse` code path to prove it is
   the face used when `fonts` is omitted. The design's build check already
   requires looking at the rendered PNG, which covers it; just don't treat
   "the OG card is in Geist" as proven until someone has looked at the image.
6. **Not verified — outside-press dismissal when the click lands on
   `Dialog.Viewport`.** The Viewport is `fixed inset-0` and paints over the
   Backdrop, so a "backdrop click" is really a Viewport click. `viewportElement`
   is stored but, within `dialog/`, only `DialogViewport.mjs` and
   `DialogStore.mjs` reference it, so dismissal is left to floating-ui's
   `useDismiss`, for which the Viewport is outside the floating element. It
   should close. I did not run it. The design's manual checklist covers
   Escape and focus return but **not** "click the dimmed area to close" —
   worth adding that one line to the keyboard/pointer walkthrough.
7. **Not verified — the build output and the two OG meta-tag checks.** Out of
   scope for a design review by instruction (no builds run). They remain the
   right checks; the single-segment `openGraph` reasoning they test is sound
   on a source read.
