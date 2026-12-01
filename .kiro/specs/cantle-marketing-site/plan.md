# Implementation plan: `cantle-marketing-site`

> **Superseded (2026-10-29).** There is no separate marketing site. The
> steering exception this spec relied on, the user-owned paths, and the
> two-host routing are replaced by `.kiro/steering/single-app.md`; the theme
> is replaced by `.kiro/steering/design.md`. The pages it built are now
> content routes inside the one app. Kept for history only.

Spec: `.kiro/specs/cantle-marketing-site/`. Design: `design.md` (follow it
exactly where it pins a class list, a string, or a path — do **not** redesign
it). Review: `design-review.json` / `design-review.md` — finding 1 is already
resolved (the steering exception landed in commit `369e84c`); **findings 2–19
are in scope and are applied as the code is written**, not as a later patch
pass.

Git root is the workspace root, so every staged path is `seeker/…` or
`.kiro/…`. Every `bun` command runs from
`/Users/amansatyawani/Desktop/rwa-borrowing-solana/seeker`.

---

## 0. Decisions this plan makes (and why)

These were open or stale in the documents. Each is now settled; do not
re-deliberate them mid-task.

| # | Decision | Why |
|---|---|---|
| D1 | **`sm` is 640px.** Target 640; review at **375 / 600 / 640 / 1280**. | `app/globals.css` and `node_modules/shadcn/dist/tailwind.css` declare no `--breakpoint-*`, so Tailwind 4's default `sm: 40rem` governs. `design.md` §Breakpoint and `PROMPT.md` §4 say 600px and are wrong about the compiled CSS. `globals.css` is off-limits, so the docs are what move — record it in the handoff, change no CSS. |
| D2 | **No serif, anywhere. No `next/font` import.** | `design.md`'s Typography claim that Lora/Merriweather are "still wired in `app/layout.tsx` and still mapped in `globals.css`" is **stale**: `app/layout.tsx` declares only `Geist` + `Geist_Mono`, and `globals.css` maps no serif variable. Record the staleness in the handoff; do not edit steering. |
| D3 | The whole `(marketing)` route group **is now format-covered**. | `.prettierignore` no longer lists it (the line is a comment explaining the exception). `format` / `format:check` and `prettier-plugin-tailwindcss` (`tailwindStylesheet: "app/globals.css"`) cover the route group like any other source, so class strings there are sorted for you. `design.md`'s formatting-coverage table and its "keep class lists short enough to order by hand" note are stale — record both. |
| D4 | **`font-heading` is used nowhere** (review finding 13, option "drop"). | It resolves to `var(--font-sans)` today, so it is a no-op; putting it on one modal title and no `<h1>`/`<h2>` would make a future display-face swap land on exactly one heading. Zero call sites is uniform and costs nothing. Remove it from `Dialog.Title`'s class list. |
| D5 | **Post dates are `2026-10-05` and `2026-10-06`** (finding 17, option "move them back"). | `PROMPT.md` is dated 2026-10-06, so the design's `10-07`/`10-08` publish after the brief that commissions them. The one-day gap the strict newest-first ordering test needs is preserved. The formatter's own test cases stay fixed inputs (`"2026-10-07"`, `"2026-10-17"`) and are unaffected. |
| D6 | **The `font-mono` allowlist is five files, not three.** | Finding 11 restates invariant 10 as a three-file grep (`num.tsx`, `post-date.tsx`, `what-we-compare.tsx`), but `design.md` also pins `font-mono` on the ticker symbol in `supported-xstocks.tsx` (block 5) and inside `prose/code.tsx` (`InlineCode`, `CodeBlock`). The three-file gate would fail on a correct implementation. Allowlist = those five, each for a stated reason: `num.tsx` (the numeral wrapper), `post-date.tsx` (classes on `<time>`), `what-we-compare.tsx` (classes on `<td>`, so the column keeps its width), `supported-xstocks.tsx` (a ticker symbol is a mono-set identifier, not a numeral — it must **not** go through `<Num>`), `prose/code.tsx` (code is mono by definition). **Flag this as a deviation from finding 11's wording in the handoff.** |
| D7 | `cn(base, className)` really does let a call site override a base utility. | `node_modules/cn@0.4.0` is a compiled drop-in for clsx + tailwind-merge, so the last conflicting utility wins. Every primitive destructures `className` out and merges it through `cn` — that is the contract call sites rely on. |
| D8 | **Dialog focus behaviour and responsive overflow are verified by execution**, through a CDP script driving the Chromium already cached at `~/Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell` (verified present). The script lives at `.kiro/specs/cantle-marketing-site/checks/marketing-dom-check.mts` and talks CDP over Bun's built-in WebSocket. | No DOM test infra exists (`jsdom`, `happy-dom`, `@testing-library/*` all absent) and `package.json` is off-limits, so the usual route is closed. CDP over a cached binary adds **no dependency and no install**. The script sits under the spec folder, outside `seeker/`, so `tsc`, `eslint`, and `prettier` never see it. **Fallback:** if the binary does not resolve, do the keyboard walkthrough by hand and record every result in the handoff as manual — do not install a browser. |
| D9 | The `/` collision is one commit: add `app/(marketing)/page.tsx`, `git rm "seeker/app/page.tsx"`, `bun run build` green **before** committing, both staged by name. | Two pages resolving to `/` is a hard `next build` error. There is never a committed tree with both files. |
| D10 | **Zero new dependencies.** | Base UI 1.8.0 (dialog parts verified in `node_modules/@base-ui/react/dialog/index.parts.d.ts`) and `next/og` are installed. If anything appears to need a dependency: **STOP**, write it up as a blocker, do not `bunx`-install and do not touch `package.json` / `bun.lock`. |

### Hard "don'ts" carried from the user and the brief

- **No "What Cantle doesn't do" section** under that or any other name — no
  section, table, list, FAQ entry, or footnote. Scope limits appear only as
  single factual sentences in prose ("Cantle is a comparison layer. It never
  moves or refinances a position for you.").
- **No invented figures.** No APY, LTV, liquidation threshold, TVL, or
  percentage anywhere — landing, blog prose, or OG card. Only registry-derived
  counts (`XSTOCKS.length`, the `isKaminoOnly` count), the three ordinals in
  how-it-works, and post dates.
- **Waitlist form is imported, never forked:**
  `import { WaitlistForm } from "@/components/waitlist-form"`. It lives **only**
  inside the dialog. No inline form section anywhere.
- **Never write** `app/globals.css`, `app/layout.tsx`, root-level brand files,
  `app/(app)/**`, `app/api/**`, `proxy.ts`, `lib/**` (except the additive
  `events.ts` carve-out), `components/ui/**`,
  `components/waitlist-form.tsx`, `next.config.ts`, `package.json`,
  `bun.lock`, `components.json`, `.env.local`. A second agent is working in
  those paths in this tree. A gate failure that originates there goes in the
  handoff, unfixed.
- **Never** `git add -A` / `git add .`. Stage by name; quote paths containing
  parentheses. Commit to `marketing` only. No push to `main`, no force-push,
  no rebase during this run.

---

## 1. Findings 2–19 → where each one lands

| # | Sev | Resolution | File(s) |
|---|---|---|---|
| 2 | MED | Summary copy becomes `<Num>{XSTOCKS.length}</Num> xStocks at launch, <Num>{kaminoOnlyCount}</Num> of them on Kamino alone.` so the tag string stays unique; gate **G3** makes it runnable. | `components/marketing/supported-xstocks.tsx` |
| 3 | MED | `size="default"` on **both** `Dialog.Close` buttons. Only `default`, `lg`, `icon` sizes are used anywhere in this spec — `xs`/`sm`/`icon-xs`/`icon-sm` carry `text-[0.8rem]` and `rounded-[min(var(--radius-md),Npx)]`, off the locked type scale and arbitrary-value radii. | `waitlist-dialog.tsx`, `mobile-nav.tsx` |
| 4 | MED | `SectionProps` → `{ id?: string; heading: string; as?: "h1" \| "h2"; eyebrow?: string; className?: string; children }`. Footer pinned to `<footer className="border-t border-border py-16">` + the same inner container. | `components/marketing/section.tsx`, `site-footer.tsx` |
| 5 | MED | New `nav-link.tsx`; assigned to header nav, mobile-nav items, footer links, the logo link, and `PostCard`'s title. `TextLink` stays for in-prose/in-copy links only. | `components/marketing/nav-link.tsx` + those call sites |
| 6 | MED | OG card's element tree and three strings pinned (accent bar / headline / subhead); `alt` agrees with the headline; `#F7F7F7` dropped from the sanctioned hex list (no panel is drawn). | `app/(marketing)/opengraph-image.tsx` |
| 7 | MED | `<nav aria-label="Main">` in the header, `<nav aria-label="Main">` in the mobile-nav popup, `<nav aria-label="Footer">` in the footer. Asserted by the DOM check. | `site-header.tsx`, `mobile-nav.tsx`, `site-footer.tsx` |
| 8 | NIT | Popups use `bg-popover text-popover-foreground` (both now sanctioned utilities). | `waitlist-dialog.tsx`, `mobile-nav.tsx` |
| 9 | NIT | `flex flex-col gap-4` on both `Dialog.Popup`s; `Dialog.Close` sits in a trailing `<div className="flex justify-end">` row, not as a full-width button. | `waitlist-dialog.tsx`, `mobile-nav.tsx` |
| 10 | NIT | Keep the grep exactly as written in `design.md` → Enforcement (**G1**) and drop the false "every arbitrary bracket" claim from the handoff's description of it: it catches `-[` / `:[`, not a bare `[&_…]` variant. No `[&_…]` variant is specified in owned code. | gate **G1**, handoff note |
| 11 | NIT | Invariants 2, 4, 9, 10 get runnable commands: **G2**, **G3**, **G4**, **G5**. G5 uses the five-file allowlist of D6. | §4 gates |
| 12 | NIT | `<ol className="grid list-none gap-6 sm:grid-cols-3">`, each `<li>` opening with `<Num>1</Num>` / `2` / `3`, so the browser marker never double-numbers. | `components/marketing/how-it-works.tsx` |
| 13 | NIT | Per **D4**: `font-heading` nowhere. | `waitlist-dialog.tsx` (class removed) |
| 14 | NIT | Copy split, pinned below in §3. | all copy-bearing files |
| 15 | NIT | Framed as docs-vs-compiled-CSS, not steering-vs-spec; see **D1**. Handoff carries it as a Planner decision. | handoff |
| 16 | NIT | Steering Typography staleness recorded; see **D2**. | handoff |
| 17 | NIT | Dates moved to `2026-10-05` / `2026-10-06`; see **D5**. | both post modules |
| 18 | NIT | Footnote the server/client split: `text-link.tsx`, `nav-link.tsx`, `card.tsx`, `chip.tsx`, `num.tsx` carry no directive — they render on the server from server parents and are bundled client-side when `mobile-nav.tsx` or `waitlist-dialog.tsx` imports them. | handoff note |
| 19 | NIT | Mobile-nav Viewport is `fixed inset-0 flex items-start overflow-y-auto` — `justify-stretch` dropped. | `mobile-nav.tsx` |

---

## 2. Analytics: the exact additions to `seeker/lib/analytics/events.ts`

**Additive only — new lines, zero changed or removed lines. `FeatureArea` is
not touched.** `EVENT_AREA` is `Record<EventName, FeatureArea>`, so both new
keys are *required* there the moment they exist in `EventMap`; `tsc` enforces
the pairing.

1. After the existing `FeatureArea` declaration, before
   `BorrowRevenueProps`:

   ```ts
   /** Where a waitlist dialog was opened from. Mirrors WaitlistDialog's prop. */
   export type WaitlistTrigger = "nav" | "hero" | "closing_band" | "blog_post"
   ```

   (75 chars — stays one line under `printWidth: 80`.)

2. Inside `EventMap`, immediately after
   `waitlist_joined: { source: "app_domain" }`:

   ```ts
   /** One per dialog open. Carries only the trigger — never an email. */
   waitlist_dialog_opened: { trigger: WaitlistTrigger }
   /** One per blog post view, fired client-side. */
   blog_post_viewed: { slug: string }
   ```

3. Inside `EVENT_AREA`, immediately after `waitlist_joined: "waitlist",`:

   ```ts
   waitlist_dialog_opened: "waitlist",
   // Placeholder area: marketing content has no FeatureArea member yet.
   // Flip to "marketing" once the app agent widens the union (request 6).
   blog_post_viewed: "system",
   ```

Call sites: `waitlist-dialog.tsx` fires `waitlist_dialog_opened` inside
`onOpenChange` when `open === true`, passing only `trigger`;
`blog-post-view.tsx` fires `blog_post_viewed` in a `useEffect` keyed on `slug`
and renders `null`. Use `capture()` from `@/lib/analytics/client` with **no key
guard** (it already no-ops without `NEXT_PUBLIC_POSTHOG_KEY` and swallows its
own errors). `WaitlistTrigger` is imported from the catalog by
`waitlist-dialog.tsx`, never redeclared. **No email, and nothing derived from
one, in any event, log line, error message, or URL.**

---

## 3. Copy: pinned vs executor's call (finding 14)

**Pinned — copy verbatim from `design.md`:** the layout `metadata` block
(title default + `"%s · Cantle"` template + description), `/blog`'s
`description`, `/blog`'s `<h1>` = `"Blog"`, both posts' entire `meta` objects
(with D5's dates), the hero `<h1>` ("Borrow USDC against your xStocks without
selling."), the `what-we-compare` `<caption>` ("Live terms appear here at
launch. Nothing on this page is estimated."), each comparison cell
(`<span aria-hidden>—</span><span className="sr-only">Live at launch</span>`),
the `supported-xstocks` summary line (finding 2's wording), the footer line
"Cantle compares borrow terms. It is not investment advice.", `© Cantle` with
**no year**, `Dialog.Title` = "Join the Cantle waitlist", the trigger label
"Join the waitlist", the hamburger's `aria-label="Open menu"`, the skip link
"Skip to content", and the OG card's three strings + `alt`.

**Executor's call (one sentence each, no figures):** `Dialog.Description`, the
waitlist band's supporting line, the footer tagline, and the 404 line under
"That page doesn't exist."

---

## 4. Invariant gates

Run from `seeker/`. `/usr/bin/grep` **by absolute path** — this shell aliases
`grep` to ripgrep, which rejects `-E` alongside `--include` and would make a
failing gate read as a passing one. **An error on stderr is a gate failure,
not a pass.**

```bash
# G1 — no raw hex, no arbitrary values. Must print nothing.
/usr/bin/grep -rnE "(#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?\b|[a-z](-|:)\[)" \
  --include='*.tsx' --include='*.ts' \
  'app/(marketing)' components/marketing content/blog \
  | /usr/bin/grep -v 'app/(marketing)/opengraph-image.tsx' \
  | /usr/bin/grep -v 'href="#'

# G2 — one waitlist form implementation. Must print nothing.
/usr/bin/grep -rn '<form' --include='*.tsx' 'app/(marketing)' components/marketing

# G3 — the "Kamino only" tag string appears exactly once. Must print 1.
/usr/bin/grep -ro 'Kamino only' --include='*.tsx' components/marketing | wc -l

# G4 — openGraph declared in exactly one segment. Must print exactly one line,
# and that line must be in app/(marketing)/layout.tsx. (So: never write the
# word openGraph in a comment inside the group.)
/usr/bin/grep -rn 'openGraph' --include='*.tsx' 'app/(marketing)'

# G5 — font-mono lives only in the five allowlisted files (decision D6).
/usr/bin/grep -rln 'font-mono' --include='*.tsx' components/marketing content/blog
# expected, exactly: num.tsx, post-date.tsx, what-we-compare.tsx,
# supported-xstocks.tsx, prose/code.tsx

# G6 — the removed section never reappears. Must print nothing.
/usr/bin/grep -rniE "what cantle (doesn't|does not) do" \
  'app/(marketing)' components/marketing content/blog

# G7 — no hardcoded ticker symbol. Must print nothing.
/usr/bin/grep -rnE '"(TSLAx|SPYx|QQQx|NVDAx|AAPLx|GOOGLx|METAx|MSTRx|HOODx|CRCLx)"' \
  --include='*.tsx' --include='*.ts' \
  'app/(marketing)' components/marketing content/blog

# G8 — no dark: variants on a forced-light host. Must print nothing.
/usr/bin/grep -rn 'dark:' --include='*.tsx' \
  'app/(marketing)' components/marketing content/blog

# G9 — no new font wiring. Must print nothing.
/usr/bin/grep -rn 'next/font' --include='*.tsx' --include='*.ts' \
  'app/(marketing)' components/marketing content/blog
```

G1 also has two sanctioned exceptions and no others:
`app/(marketing)/opengraph-image.tsx` (Satori cannot resolve `oklch()` custom
properties) and `public/brand/*.svg` (standalone files with no CSS context,
never reached by the command).

---

## 5. Commit order

| # | Message | Contents |
|---|---|---|
| C1 | `feat(marketing): catalog waitlist dialog and blog view events` | `seeker/lib/analytics/events.ts` only. Lands first so every later call site typechecks. |
| C2 | `feat(marketing): brand mark and press assets` | `seeker/components/marketing/cantle-logo.tsx`, `seeker/public/brand/*.svg` |
| C3 | `feat(marketing): marketing chrome, primitives, and landing sections` | `seeker/app/(marketing)/{layout,not-found,opengraph-image}.tsx` + all of `seeker/components/marketing/*.tsx` except the three blog leaves. **No `(marketing)/page.tsx` yet**, so `/` is still the placeholder and the tree builds. |
| C4 | `feat(marketing): landing page at / and remove the placeholder` | **THE ATOMIC COMMIT.** Adds `seeker/app/(marketing)/page.tsx`, deletes `seeker/app/page.tsx`. `bun run build` must be green before it is made. Nothing else in it. |
| C5 | `feat(marketing): file-based blog with two posts` | `seeker/app/(marketing)/blog/**`, `seeker/content/blog/**`, `seeker/components/marketing/{post-card,post-date,blog-post-view}.tsx`, `seeker/components/marketing/prose/**` |
| C6 | `docs(marketing): handoff for cantle-marketing-site` | `.kiro/specs/cantle-marketing-site/handoffs/marketing-1.md`, `.kiro/specs/cantle-marketing-site/plan.md`, `.kiro/specs/cantle-marketing-site/checks/marketing-dom-check.mts` |

---

# Implementation Plan

- [ ] 1. **Preflight: confirm the branch and record a baseline gate.**
      Another agent is active in this tree, so a pre-existing failure must be
      distinguishable from one you caused. Confirm the branch, confirm
      `app/(marketing)`, `components/marketing`, `content`, and `public/brand`
      do not exist yet, then run the whole gate on the untouched tree and write
      the five results down for the handoff. Also read `seeker/.env.local` and
      note whether `NEXT_PUBLIC_APP_HOSTNAME` is set — if it is `localhost:3000`,
      `proxy.ts` rewrites plain `localhost:3000/` to `/waitlist` and the landing
      page is only reachable with a `Host: cantlefinance.xyz` header. Do not
      edit `.env.local` or `proxy.ts`.
      Files: none (read-only).
      Verify: `git rev-parse --abbrev-ref HEAD` prints `marketing` (if not,
      `git checkout marketing` and do not proceed on any other branch); then
      from `seeker/`: `bun run typecheck`, `bun run lint`,
      `bun run format:check`, `bun test`, `bun run build` — each result
      recorded as the baseline.

- [ ] 2. **Add the two events to the catalog.**
      Apply §2 exactly: the `WaitlistTrigger` type, two `EventMap` keys, two
      `EVENT_AREA` entries. New lines only — no existing line changed,
      reflowed, or removed, and `FeatureArea` stays two lines.
      Files: `seeker/lib/analytics/events.ts`
      Verify: `bun run typecheck` passes (it fails if an `EVENT_AREA` entry is
      missing, which is the catalog-first enforcement);
      `bunx prettier --check lib/analytics/events.ts` passes, proving Prettier
      wants no reflow; `git diff --numstat seeker/lib/analytics/events.ts`
      shows **0 deletions**. Then commit **C1** staging that one file by name.

- [ ] 3. **Build the brand mark and the three press SVGs.**
      `cantle-logo.tsx` is a 24×24 `viewBox="0 0 24 24"` server component: a
      hairline ring with one filled segment (a *cantle* is a segment cut from a
      circle), ring path `fill="currentColor"`, segment path
      `className="fill-primary"`, `aria-hidden` by default, and a `title` prop
      that switches it to `role="img"` with a `<title>` child. Props:
      `{ className?: string; title?: string }`, default `size-6`. No hex in the
      component. Then write `public/brand/{cantle-mark,cantle-wordmark,cantle-mark-mono}.svg`
      as standalone copies of the same geometry — the only place literal
      `#AA87FA` / `#0A0A0A` is allowed outside the OG card. The geometry is
      **locked for implementation**: build it, don't re-deliberate it; the
      handoff flags it as a taste call the user may swap (one component plus
      three SVGs).
      Files: `seeker/components/marketing/cantle-logo.tsx`,
      `seeker/public/brand/cantle-mark.svg`,
      `seeker/public/brand/cantle-wordmark.svg`,
      `seeker/public/brand/cantle-mark-mono.svg`
      Verify: `bun run typecheck`, `bun run lint`, `bun run format` then
      `bun run format:check` all pass; gate **G1** prints nothing (the
      component carries no hex and `public/` is never reached). Then commit
      **C2** staging the four files by name.

- [ ] 4. **Build the six shared primitives.**
      One item because they are one coherent surface and every later component
      imports them. Each destructures `className` out and merges it through
      `cn` from `@/lib/utils` (not the bare `"cn"` specifier), and spreads its
      remaining props onto the DOM element — that forwarding is what makes
      Base UI's `render` prop work (`useRenderElement.mjs` ends in
      `cloneElement(render, mergedProps)`), and it is not typecheckable, so it
      is checked by reading.
      - `num.tsx` — `<span className="font-mono tabular-nums">`. The **only**
        numeral wrapper. Every rendered numeral goes through it except the
        four allowlisted exceptions in D6.
      - `chip.tsx` — `cva`: `accent` → `bg-accent text-accent-foreground`,
        `muted` → `bg-muted text-muted-foreground`; both
        `rounded-md px-2 py-1 text-xs font-medium`.
      - `card.tsx` — `rounded-lg border border-border bg-card p-6`.
      - `text-link.tsx` — transparent `next/link` wrapper,
        `React.ComponentProps<typeof Link>`, carrying
        `rounded-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50`.
        In-prose and in-copy links only.
      - `nav-link.tsx` (**finding 5**) — transparent `next/link` wrapper,
        `rounded-sm text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50`,
        **no underline**. Bare `next/link` has no `focus-visible` ring at all
        (`globals.css`'s `*` rule sets `outline-ring/50`, which is not one), so
        every nav-ish link goes through this.
      - `section.tsx` (**finding 4**) — props
        `{ id?: string; heading: string; as?: "h1" | "h2"; eyebrow?: string; className?: string; children }`,
        rendering:

        ```tsx
        <section
          id={id}
          aria-labelledby={id ? `${id}-title` : undefined}
          className={cn("scroll-mt-16 py-16 sm:py-24", className)}
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            {eyebrow ? <Chip variant="accent">{eyebrow}</Chip> : null}
            {/* Heading tag from `as`, default "h2". h1 -> text-4xl
                sm:text-6xl, h2 -> text-3xl. id={`${id}-title`} only when
                `id` is set, so aria-labelledby never dangles. */}
            {children}
          </div>
        </section>
        ```

        `scroll-mt-16` (64px) clears the 57px sticky header with 7px to spare.
      Files: `seeker/components/marketing/{num,chip,card,text-link,nav-link,section}.tsx`
      Verify: `bun run typecheck`, `bun run lint`, `bun run format:check`;
      gates **G1** and **G5** (G5 lists only `num.tsx` at this point).

- [ ] 5. **Build the chrome: header, mobile nav, footer, and the group layout.**
      - `site-header.tsx` (server) — `<header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur">` with the
        inner bar pinned to
        `mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4 sm:px-6`
        (56px + 1px border = 57px; `h-14`, not padding, so the total can't
        depend on the tallest child). Left: `NavLink href="/"` with
        `<CantleLogo />` + a `<span>Cantle</span>` wordmark (override the
        muted colour via `className`, which `cn` merges — see D7). Centre:
        `<nav aria-label="Main" className="hidden sm:flex …">` with
        `NavLink`s to `#how-it-works`, `#what-we-compare`,
        `#supported-xstocks`, `/blog`. Right:
        `<WaitlistDialog trigger="nav" />` — visible at **every** width — and
        `<MobileNav />` inside an `sm:hidden` wrapper.
      - `mobile-nav.tsx` (`"use client"`) — the one **controlled**
        `Dialog.Root` in this spec (`useState` + `open`/`onOpenChange`).
        Trigger `<Button variant="ghost" size="icon" aria-label="Open menu">`
        wrapping an `aria-hidden` `IconMenu2`. Portal → Backdrop
        (`fixed inset-0 bg-foreground/20`) → Viewport
        (`fixed inset-0 flex items-start overflow-y-auto` — **finding 19**, no
        `justify-stretch`) → Popup
        (`flex w-full flex-col gap-4 border-b border-border bg-popover p-6 text-popover-foreground`
        — **findings 8, 9**). Inside: `Dialog.Title` "Menu" (`text-xl`),
        `<nav aria-label="Main" className="flex flex-col gap-4">` of four
        `NavLink`s each closing the menu from its **own** `onClick`
        (`setOpen(false)`) while staying a real `<a>` — never wrapped in
        `Dialog.Close`, and **never** `nativeButton={false}` (that yields
        `<a role="button">`). Trailing `<div className="flex justify-end">`
        with `<Dialog.Close render={<Button variant="outline" size="default">Close</Button>} />`
        (**finding 3**). `modal` stays at its default `true`. No analytics
        event. No waitlist trigger inside the menu — the header's is already
        visible at that width.
      - `site-footer.tsx` (server) — `<footer className="border-t border-border py-16">`
        with the same `mx-auto w-full max-w-6xl px-4 sm:px-6` inner container
        (**finding 4**): logo + wordmark, the executor's one-line tagline,
        `<nav aria-label="Footer">` with the three section anchors and `/blog`
        as `NavLink`s, the pinned "Cantle compares borrow terms. It is not
        investment advice." line, and `© Cantle` with **no year** (the page is
        prerendered, so a `new Date()` year would freeze at build time). No
        waitlist trigger, and no link to the app host.
      - `app/(marketing)/layout.tsx` (server) — exports the `metadata` block
        from `design.md` §Metadata **verbatim**: `metadataBase: new URL(MARKETING_ORIGIN)`
        with `const MARKETING_ORIGIN = "https://cantlefinance.xyz"`, the
        title default + `"%s · Cantle"` template, the pinned description,
        `applicationName`, `alternates: { canonical: "/" }`,
        `openGraph: { type: "website", siteName: "Cantle" }` — **exactly those
        two keys, no `title`, `description`, `url`, or `images`** — and
        `twitter: { card: "summary_large_image" }` with **no `images`**. Those
        omissions are load-bearing: `postProcessMetadata` auto-fills
        `og:title`/`og:description` per page and `twitter.images` from
        `openGraph.images`, and declaring any of them breaks the chain. Render
        the skip link as the first focusable element
        (`<a href="#main" className="sr-only focus:not-sr-only …">Skip to content</a>`),
        then `<SiteHeader />`, `<main id="main">{children}</main>`,
        `<SiteFooter />`.
      Files: `seeker/components/marketing/{site-header,mobile-nav,site-footer}.tsx`,
      `seeker/app/(marketing)/layout.tsx`
      Verify: `bun run typecheck`, `bun run lint`, `bun run format:check`;
      gate **G4** prints exactly one line and it is in `layout.tsx`; gates
      **G1**, **G8**, **G9** print nothing.

- [ ] 6. **Build the waitlist dialog.**
      `waitlist-dialog.tsx`, `"use client"`. Props
      `{ trigger: WaitlistTrigger; label?: string; variant?: "default" | "outline"; size?: "default" | "lg" }`
      with `WaitlistTrigger` **imported** from `@/lib/analytics/events`.
      Uncontrolled `Dialog.Root` with
      `onOpenChange={(open) => { if (open) capture("waitlist_dialog_opened", { trigger }) }}`;
      `Dialog.Trigger render={<Button variant={variant} size={size}>{label}</Button>}`
      (default label "Join the waitlist"); Portal → Backdrop
      (`fixed inset-0 bg-foreground/20`) → Viewport
      (`fixed inset-0 flex items-start justify-center overflow-y-auto p-4 sm:items-center`
      — the scroll belongs here, Viewport supplies none of its own) → Popup
      (`flex w-full max-w-sm flex-col gap-4 rounded-lg border border-border bg-popover p-6 text-popover-foreground`
      — **findings 8, 9**). Inside, in this order: `Dialog.Title` `text-xl`
      (**no `font-heading`** — D4) "Join the Cantle waitlist",
      `Dialog.Description` `text-sm text-muted-foreground` (executor's copy,
      one sentence, no figures), `<WaitlistForm />` imported from
      `@/components/waitlist-form`, then
      `<div className="flex justify-end">` holding
      `<Dialog.Close render={<Button variant="outline" size="default">Close</Button>} />`
      (**finding 3**; Close must be inside the Popup, per `DialogRoot.d.ts`,
      so touch screen readers can escape). Leave `modal`, `initialFocus`, and
      `finalFocus` at their defaults — they are the focus trap, the scroll
      lock, the inert backdrop, focus-into-the-email-input, and
      focus-back-to-the-trigger. No animation, no `keepMounted`. The dialog
      adds no validation, no fetch, and no error handling, and never reads the
      form's state, so no email can reach an event. It cannot auto-close on
      success (`WaitlistForm` has no `onSuccess`); that is accepted and
      becomes a non-blocking request, not a fork.
      Files: `seeker/components/marketing/waitlist-dialog.tsx`
      Verify: `bun run typecheck`, `bun run lint`, `bun run format:check`;
      gate **G2** prints nothing (no second `<form>`); gate **G1** prints
      nothing.

- [ ] 7. **Build the 404 boundary and the OG card.**
      - `app/(marketing)/not-found.tsx` (server) — the group's only 404 UI; it
        inherits the layout, so no theme handling. One `<h1>` "That page
        doesn't exist.", the executor's one line, and two `TextLink`s to `/`
        and `/blog`. No metadata export (Next injects `noindex` for a 404).
      - `app/(marketing)/opengraph-image.tsx` (**finding 6**) — `next/og`
        file convention. Exports `alt = "Cantle — borrow USDC against your xStocks"`,
        `size = { width: 1200, height: 630 }`, `contentType = "image/png"`,
        and a default `Image()` returning `new ImageResponse(…, { ...size })`.
        Pinned tree, inline styles only, `display: "flex"` declared on every
        multi-child container, `#FFFFFF` background and `80px` padding:
        (1) an 8px × 160px `#AA87FA` accent bar, (2) the headline "Borrow USDC
        against your xStocks" at 64px `#0A0A0A`, (3) the subhead "Live borrow
        terms on Kamino and Jupiter Lend, side by side." at 32px `#0A0A0A` at
        70% opacity. **No `fonts` array** — next/og's bundled default is
        `Geist-Regular.ttf`, already the locked typeface. No images, no data
        fetching, no `display: grid` (Satori lacks it), no params, no
        `#F7F7F7` (nothing draws a panel).
      Files: `seeker/app/(marketing)/not-found.tsx`,
      `seeker/app/(marketing)/opengraph-image.tsx`
      Verify: `bun run typecheck`, `bun run lint`, `bun run format:check`;
      gate **G1** still prints nothing (the OG file is excluded in the
      command's own pipeline, and it is the only `.tsx` with hex).

- [ ] 8. **Build the five landing sections.**
      All five compose `Section`; none of them is a page yet.
      - `hero.tsx` — `Section as="h1"` with no `id`: `<Chip variant="accent">Solana · xStocks</Chip>`
        eyebrow, the pinned `<h1>`, a lead paragraph (`text-lg`) naming the
        comparison angle, `<WaitlistDialog trigger="hero" size="lg" />`, a
        secondary `TextLink` to `#what-we-compare`, a derived
        `<Num>{XSTOCKS.length}</Num> xStocks at launch` line, and the one
        honest scope sentence ("Cantle is a comparison layer. It never moves or
        refinances a position for you."). The `lg` button is 4px taller than
        `default` and that is all this scale has — do **not** reach for a
        custom height or arbitrary padding.
      - `how-it-works.tsx` — `id="how-it-works"`;
        `<ol className="grid list-none gap-6 sm:grid-cols-3">` (**finding 12**:
        `list-none` so the browser marker doesn't double-number), each `<li>`
        opening with `<Num>1</Num>` / `2` / `3`, then an `aria-hidden` icon
        (`IconWallet`, `IconScale`, `IconArrowRight`), a step title, and one
        line of copy. Steps: *Connect a wallet*, *Compare live terms*, *Borrow
        on the protocol you picked*. No timing or fee claims.
      - `what-we-compare.tsx` — `id="what-we-compare"`. A native
        `<table>` with `<caption>` (pinned), `<th scope="col">` *Kamino* /
        *Jupiter Lend* and `<th scope="row">` *Max LTV*, *Borrow APY*,
        *Liquidation threshold*, *Available liquidity*. **Every cell is the
        pinned empty state**, inside a `font-mono tabular-nums
        text-muted-foreground` `<td>` so the column keeps its width when a real
        value lands. The component takes **no numeric props at all** — there is
        structurally nothing to fill with a fake value. Wrap the table in an
        `overflow-x-auto` div as a safety net. Below it, two sentences on rate
        basis: Jupiter quotes a nominal rate in basis points, Kamino quotes an
        APY, Cantle converts before it compares. **No percentages, no ratios,
        no example figures.**
      - `supported-xstocks.tsx` — `id="supported-xstocks"`. Derived
        **entirely** from `@/lib/jupiter/xstocks`: map `XSTOCK_CATEGORIES` for
        group order and labels, filter `XSTOCKS` by `category`, tag with
        `isKaminoOnly(x)`. No local ticker array, no local category list, no
        second Kamino-only list. Summary line above the grid, per **finding
        2**: `<Num>{XSTOCKS.length}</Num> xStocks at launch, <Num>{kaminoOnlyCount}</Num> of them on Kamino alone.`
        Grid `grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5`; each card
        `flex min-w-0 items-center gap-2` (the `min-w-0` is load-bearing — a
        flex child without it refuses to shrink below its content and pushes
        the grid past the viewport) holding a `next/image` of `x.logo` at 32×32
        with `alt=""` + `aria-hidden`, `x.symbol` in `font-mono` (D6 — **not**
        through `<Num>`), `x.name` in `truncate text-muted-foreground`, and
        `<Chip variant="accent">Kamino only</Chip>` when `isKaminoOnly(x)` —
        the tag's **only** occurrence in the tree, and it carries text, so
        meaning is never colour alone.
      - `waitlist-band.tsx` — `Section className="bg-card"` with no `id`: a
        heading, the executor's one supporting line, and
        `<WaitlistDialog trigger="closing_band" />`. **No inline form.** This
        is the bottom-of-page CTA; the footer deliberately renders no trigger.
      Files: `seeker/components/marketing/{hero,how-it-works,what-we-compare,supported-xstocks,waitlist-band}.tsx`
      Verify: `bun run typecheck`, `bun run lint`, `bun run format` then
      `bun run format:check`; gates **G1**, **G3** (prints `1`), **G5**
      (now also lists `what-we-compare.tsx` and `supported-xstocks.tsx`),
      **G6**, **G7**, **G8**, **G9**; then `bun run build` passes and `/` is
      still the placeholder route. Commit **C3**, staging
      `seeker/app/(marketing)/layout.tsx`,
      `"seeker/app/(marketing)/not-found.tsx"`,
      `"seeker/app/(marketing)/opengraph-image.tsx"` and each
      `seeker/components/marketing/*.tsx` by name.

- [ ] 9. **THE ATOMIC `/` COMMIT — add the landing page and delete the
      placeholder in one commit.**
      `app/(marketing)/page.tsx` renders blocks 2–6 in order — `<Hero />`,
      `<HowItWorks />`, `<WhatWeCompare />`, `<SupportedXstocks />`,
      `<WaitlistBand />` — and **nothing else**: no metadata export (it
      inherits `title.default` and the layout's canonical), no `openGraph`, no
      `searchParams`, no `cookies()`/`headers()`/`connection()`, no
      `new Date()`. In the **same** working-tree change, remove the
      placeholder: `git rm "seeker/app/page.tsx"`. Never leave a committed
      tree where both files exist — two pages resolving to `/` is a hard build
      error.
      Files: create `seeker/app/(marketing)/page.tsx`, delete
      `seeker/app/page.tsx`
      Verify, in this order: `bun run typecheck`, `bun run lint`,
      `bun run format:check` pass; **`bun run build` passes** and its route
      table lists `/` as a prerendered static route (plus `/opengraph-image`);
      `git status --porcelain` shows exactly the one addition and the one
      deletion. Then commit **C4** staging only
      `"seeker/app/(marketing)/page.tsx"` and the staged deletion, and confirm
      with `git show --stat HEAD` that both the `A` and the `D` are in that one
      commit.

- [ ] 10. **Build the prose primitives and the three blog leaves.**
      `components/marketing/prose/` exports small server components through a
      barrel so a post has one import. There is no
      `@tailwindcss/typography`, so nothing styles raw HTML — these components
      *are* the styling.
      - `prose.tsx` — `Prose` (an `<article>`-level
        `flex flex-col gap-6 max-w-2xl` container; `max-w-2xl` is a scale
        value, **not** a `ch`-based arbitrary class) and `Lead` (`text-lg`).
      - `heading.tsx` — `H2` (`scroll-mt-16 text-xl font-medium`), `H3`
        (`text-base font-medium`).
      - `text.tsx` — `P` (`text-base leading-relaxed text-foreground`),
        `Strong`.
      - `list.tsx` — `List`, `ListItem`.
      - `code.tsx` — `InlineCode`, `CodeBlock`
        (`overflow-x-auto rounded-lg bg-muted p-4 font-mono text-sm`, so a long
        line scrolls inside the block instead of widening the page). No syntax
        highlighting — that needs a dependency.
      - `callout.tsx` — `Callout`
        (`rounded-lg bg-accent p-4 text-sm text-accent-foreground`).
      - `index.ts` — barrel re-exporting all of the above **plus `Num`** from
        `../num`, so a post never hand-writes `font-mono tabular-nums`.
      Then the three blog leaves: `post-date.tsx`
      (`<time dateTime={iso} className="font-mono tabular-nums">{formatPostDate(iso)}</time>`),
      `post-card.tsx` (one index row: the title as a `NavLink` to
      `/blog/${meta.slug}` per **finding 5**, the description, and
      `<PostDate />`), and `blog-post-view.tsx` (`"use client"`,
      `useEffect` keyed on `slug` firing `capture("blog_post_viewed", { slug })`,
      returns `null`; it double-fires in dev under Strict Mode and once in
      production — no `useRef` latch).
      Files: `seeker/components/marketing/prose/{index.ts,prose.tsx,heading.tsx,text.tsx,list.tsx,code.tsx,callout.tsx}`,
      `seeker/components/marketing/{post-date,post-card,blog-post-view}.tsx`
      Verify: `bun run typecheck`, `bun run lint`, `bun run format:check`;
      gate **G5** now lists exactly the five allowlisted files; gate **G1**
      prints nothing.

- [ ] 11. **Build the blog registry, both posts, and the registry test.**
      `content/blog/index.ts` exports `BlogPostMeta`
      (`slug`, `title`, `description`, `date` as `"YYYY-MM-DD"` — **no
      `readingMinutes`**, since a TSX post has no countable word source and a
      hand-typed estimate is an invented number), `BlogPost`
      (`{ meta, Component }`), `BLOG_POSTS` built from static imports and
      sorted **once at module scope** by
      `b.meta.date.localeCompare(a.meta.date)` (lexicographic is exact for ISO
      dates and needs no `Date`), `postBySlug` (a `find`, exact and
      case-sensitive), and `formatPostDate` — which splits the ISO string on
      `-`, indexes a literal `["Jan", …, "Dec"]` array, and returns
      `"07 Oct 2026"` with the **day left zero-padded**. No
      `toLocaleDateString`, no `Intl`: both depend on the runtime's ICU data
      and are a classic hydration mismatch. The padding is the point —
      `tabular-nums` equalises figure widths, not digit counts, so an unpadded
      day defeats the reason `PostDate` carries it.
      Then both posts, each exporting a typed `meta` plus a default component
      composed from the prose barrel. `meta` is **pinned** in `design.md` with
      D5's dates: `borrow-against-an-xstock` → `date: "2026-10-05"`,
      `two-protocols-two-rate-bases` → `date: "2026-10-06"` (the one-day gap is
      what makes the strict newest-first ordering assertion mean something).
      Post 1, *"What borrowing against an xStock actually involves"*: what an
      xStock is (Backed Finance issuance, Token-2022 mints, 8 decimals — facts
      from the registry), what a collateralised borrow is and that the
      collateral stays yours while the loan is open, the four terms that decide
      the deal mapped to the landing table, liquidation stated plainly as the
      risk, and what Cantle does — compare, then build the transaction on the
      protocol the user picked, never move a position. Closing `Callout`:
      compares borrow terms, not investment advice. Post 2, *"Two protocols
      quote borrow rates two different ways"*: Jupiter's vault `borrowRate` is
      nominal bps, Kamino's `borrowApy` is already an APY, adjacent raw columns
      compare different quantities; show `Math.expm1(bps / 10_000)` in a
      `CodeBlock`; then **derive** the Jupiter-listed and Kamino-only counts
      from `XSTOCKS` + `isKaminoOnly` at render time (never "4 of 10"), both
      wrapped in `<Num>`. **Neither post contains an APY, LTV, liquidation
      threshold, or any other protocol figure**, and both are real, substantive
      prose — no lorem, no placeholder. Keep both posts' import graph to the
      prose barrel and `@/lib/jupiter/xstocks` only — **no `next/link`, no
      `next/image`, nothing `server-only`** — so `bun test` can import the
      registry without a Next runtime.
      `content/blog/registry.test.ts` (`bun:test`, example-based — the registry
      is a fixed two-element array, so `fast-check` buys nothing) asserts:
      every `slug` unique; every `slug` matches `^[a-z0-9-]+$` (this is what
      turns the "no slug sanitising needed" claim from asserted into checked);
      every `date` matches `^\d{4}-\d{2}-\d{2}$`; `BLOG_POSTS` is strictly
      newest-first; `postBySlug` returns the right post for each registry slug
      and `undefined` for an unknown one;
      `formatPostDate("2026-10-07") === "07 Oct 2026"` and
      `formatPostDate("2026-10-17") === "17 Oct 2026"` (the pair pins equal
      width).
      Files: `seeker/content/blog/index.ts`,
      `seeker/content/blog/borrow-against-an-xstock.tsx`,
      `seeker/content/blog/two-protocols-two-rate-bases.tsx`,
      `seeker/content/blog/registry.test.ts`
      Verify: `bun test` passes with all registry cases green;
      `bun run typecheck`, `bun run lint`, `bun run format:check`; gates
      **G1**, **G5**, **G6**, **G7** clean.

- [ ] 12. **Build the two blog routes.**
      - `app/(marketing)/blog/page.tsx` (server) — static
        `metadata` with `title: "Blog"` (rendered "Blog · Cantle" by the
        layout template), the pinned `description`, and
        `alternates: { canonical: "/blog" }`. **No `openGraph` key** — gate G4
        depends on it. Renders `<h1 className="text-3xl sm:text-4xl">Blog</h1>`
        and `BLOG_POSTS.map` into `PostCard`s, newest first straight from the
        pre-sorted array.
      - `app/(marketing)/blog/[slug]/page.tsx` (server) —
        `generateStaticParams()` returning
        `BLOG_POSTS.map((post) => ({ slug: post.meta.slug }))`;
        **`dynamicParams` deliberately not set** (its default `true` is what
        lets an unknown slug reach the page function so `notFound()` fires in
        production, not only in dev); `generateMetadata({ params }: { params: Promise<{ slug: string }> })`
        typed **explicitly** (the generated `PageProps` helper lives in
        `.next/types/**`, which does not exist before a build, and `typecheck`
        is bare `tsc --noEmit`) returning the post's `title`, `description`,
        and ``alternates: { canonical: `/blog/${slug}` }`` — and, for an
        unknown slug, `{ title: "Post not found", alternates: { canonical: null } }`,
        where the explicit `null` stops the 404 inheriting the layout's `"/"`;
        it must **never throw** (a throw becomes a 500 instead of a 404). The
        page awaits `params`, calls `postBySlug`, and `notFound()` on a miss —
        in the render path, not inside a `try`/`catch`, not in an un-awaited
        promise. Then it renders `<BlogPostView slug={slug} />`, an
        `<article>` header with `<h1 className="text-3xl sm:text-4xl">` and
        `<PostDate />`, `<post.Component />` inside `<Prose>`, a "Back to blog"
        `TextLink`, and `<WaitlistDialog trigger="blog_post" />`. No
        `<Suspense>`, no streaming, no `loading.tsx` — that is what keeps the
        404 a real `404` status.
      Files: `seeker/app/(marketing)/blog/page.tsx`,
      `seeker/app/(marketing)/blog/[slug]/page.tsx`
      Verify: `bun run typecheck`, `bun run lint`, `bun run format` then
      `bun run format:check`, `bun test`; **`bun run build`** passes and lists
      `/`, `/blog`, `/blog/borrow-against-an-xstock`,
      `/blog/two-protocols-two-rate-bases` as prerendered; gate **G4** still
      prints exactly one line. Then commit **C5**, staging
      `"seeker/app/(marketing)/blog/page.tsx"`,
      `"seeker/app/(marketing)/blog/[slug]/page.tsx"`, the four
      `seeker/content/blog/*` files, the seven
      `seeker/components/marketing/prose/*` files, and
      `seeker/components/marketing/{post-card,post-date,blog-post-view}.tsx`
      by name.

- [ ] 13. **Run the HTTP verification sweep — dev server first, then the
      production build.**
      Pass 1, `bun run dev` on port 3000: `curl` `/`, `/blog`, both
      `/blog/<slug>` paths, `/blog/does-not-exist`, and `/opengraph-image`, and
      confirm each returns a page rather than a dev overlay — dev is where a
      client-boundary mistake or a bad import surfaces as a readable error, and
      it is the only pass that exercises Strict Mode's double-invoked effects.
      Stop the dev server before pass 2 (same port).
      Pass 2, `bun run build && bun run start` (port 3000), then, with `curl`:
      `/` → 200; `/blog` → 200; each `/blog/<slug>` → 200;
      `/blog/does-not-exist` → **404** and a body containing the marketing
      chrome (header, footer, the 404 `<h1>`) — the rendered-chrome half is the
      hard check, the status is soft per `not-found.md`'s streamed-response
      caveat, so a `200` here is recorded in the handoff, not engineered
      around; `/opengraph-image` → 200 with `content-type: image/png`, saved to
      a temp file where `file` reports `PNG image data, 1200 x 630` (then
      delete the temp file); the HTML of `/` **and** of one `/blog/<slug>` each
      contains an `og:image` **and** a `twitter:image` whose URL begins
      `/opengraph-image` (assert the prefix, not an exact string — Next appends
      a cache-busting query), and on the post page `og:title` is the **post's**
      title, not the site default; `curl -H "Host: app.cantlefinance.xyz" http://localhost:3000/`
      still lands on the waitlist page. If `NEXT_PUBLIC_APP_HOSTNAME` is set to
      `localhost:3000` (item 1), use `-H "Host: cantlefinance.xyz"` for the
      marketing paths rather than editing anything.
      Files: none (verification only; record every result for the handoff).
      Verify: every assertion above in both passes, with the two OG-tag checks
      run on **two** routes — the landing page is the easy case, a post is the
      one that would catch a stray `openGraph` declaration below the layout.

- [ ] 14. **Verify the dialog a11y and responsive behaviour by execution.**
      Write `.kiro/specs/cantle-marketing-site/checks/marketing-dom-check.mts`
      (outside `seeker/`, so `tsc`, `eslint`, and `prettier` never see it; it
      adds **no dependency**). It launches the already-cached
      `~/Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell`
      with `--headless --remote-debugging-port=<port>`, connects to the CDP
      WebSocket with Bun's built-in `WebSocket`, and drives
      `Page.navigate`, `Emulation.setDeviceMetricsOverride`,
      `Runtime.evaluate`, and `Input.dispatchKeyEvent` against
      `bun run start` on port 3000. It must exit non-zero on any failed
      assertion and print one line per check. Assertions:
      (a) for each of the three landing triggers (nav, hero, closing band):
      clicking it moves `document.activeElement` into the popup and onto the
      email input; the popup's `aria-labelledby` resolves to the visible
      element whose text is "Join the Cantle waitlist"; its
      `aria-describedby` resolves to the description; tabbing past the last
      focusable element keeps focus inside the popup (nothing outside it ever
      becomes `activeElement`); **Escape** closes it and `activeElement` is
      the trigger that opened it;
      (b) at 375px: the hamburger's accessible name is "Open menu"; opening it
      moves focus inside; clicking "How it works" closes the popup, leaves
      `getComputedStyle(document.body).overflow` **not** `"hidden"` (scroll
      unlocked), sets `location.hash` to `#how-it-works`, and leaves that
      heading's `getBoundingClientRect().top >= 57` (clear of the sticky bar);
      (c) at 375 / 600 / 640 / 1280 px, on `/`, `/blog`, and one post:
      `document.documentElement.scrollWidth <= window.innerWidth + 1` — no
      horizontal overflow at any width;
      (d) the hamburger is present at 375 and 600 and absent at 640 and 1280,
      while the nav waitlist CTA is present at all four (this is the 640px
      switch of **D1**);
      (e) at 375×400: opening the waitlist dialog leaves the title's
      `getBoundingClientRect().top >= 0` and the scrollable viewport element's
      `scrollHeight > clientHeight`, i.e. the popup scrolls inside
      `Dialog.Viewport` instead of overflowing both edges;
      (f) every page has exactly one `<h1>` and no skipped heading level;
      every `<nav>` has a non-empty `aria-label`; every `<img>` has an `alt`
      attribute; the skip link is the first focusable element and leaves
      `sr-only` on focus;
      (g) with `Runtime.consoleAPICalled` and `Log.entryAdded` subscribed from
      before navigation, **zero** console errors or React warnings on `/`,
      `/blog`, and each post — this is the assertion that catches a hydration
      mismatch, which is the specific failure the locale-free `formatPostDate`
      exists to prevent, so run it against `bun run dev` as well as
      `bun run start`.
      If the binary does not resolve, **do not install one**: perform the same
      walkthrough by hand in a real browser and record each result in the
      handoff as manual, per **D8**.
      Files: `.kiro/specs/cantle-marketing-site/checks/marketing-dom-check.mts`
      Verify: `bun .kiro/specs/cantle-marketing-site/checks/marketing-dom-check.mts`
      exits `0` with every check printed as passing; paste the output into the
      handoff. Also eyeball the saved OG PNG at 1200×630 and record that.

- [ ] 15. **Final full gate, then the handoff commit.**
      Re-run the complete gate on the merged tree and write the handoff.
      `.kiro/specs/cantle-marketing-site/handoffs/marketing-1.md` follows
      `agent-workflow.md`'s format (files changed; Done_Gate results;
      deviations; open questions) and **must** also record: the `app/page.tsx`
      deletion and that commit **C4** carries it; that `public/brand/*.svg`
      duplicates the inline logo geometry with nothing enforcing sync; that
      `opengraph-image.tsx` and `public/brand/*.svg` are the only files with
      literal hex, and why; the brand-mark geometry flagged as a design choice
      the user may swap (one component plus three SVGs); the OG-tag results on
      **both** `/` and a post; that `events.ts` gained two `EventMap` keys, two
      `EVENT_AREA` entries, and one exported type — `FeatureArea` untouched, so
      `blog_post_viewed` sits under `"system"` as a commented placeholder; the
      `PROMPT.md` §1 deliverable-3 deviation on OG-image placement; that an
      unmatched marketing URL still gets Next's default 404 until root
      `app/not-found.tsx` exists; the **D1** breakpoint discrepancy (docs say
      600px, compiled CSS gives 640px — Planner's call which one moves, no CSS
      touched); the **D2** steering Typography staleness (Lora/Merriweather
      gone from `app/layout.tsx` and `globals.css`); the **D3**
      `.prettierignore` change that makes `design.md`'s formatting-coverage
      table stale; the **D6** five-file `font-mono` allowlist as a deviation
      from finding 11's three-file wording, with the reason; the **finding 10**
      correction that G1's bracket half catches `-[`/`:[` and not a bare
      `[&_…]` variant; the **finding 18** server/client footnote; which
      verifications were executed by CDP versus by hand; and the seven
      non-blocking requests for the app agent and the Planner from `design.md`
      §Requests.
      Files: `.kiro/specs/cantle-marketing-site/handoffs/marketing-1.md`
      Verify: from `seeker/` — `bun run typecheck`, `bun run lint`,
      `bun run format`, `bun run format:check`, `bun test`, `bun run build` all
      pass; gates **G1**–**G9** all give their expected output with nothing on
      stderr; any remaining failure originates **outside** owned files and is
      listed in the handoff rather than fixed. Then commit **C6** staging the
      handoff, this plan, and the check script by name, and confirm with
      `git log --oneline -6` that C1–C6 are on `marketing` and that
      `git rev-parse --abbrev-ref HEAD` is still `marketing`.

---

## 6. If something blocks

File a blocker at `.kiro/specs/cantle-marketing-site/handoffs/marketing-1.md`
(same path, blocker format from `agent-workflow.md`) and **stop** rather than
expanding scope, for any of these:

- A dependency appears necessary. There is no approval path:
  `package.json` and `bun.lock` are off-limits, and `bunx`-installing is not a
  workaround.
- A gate can only pass by editing a user-owned or app-agent-owned path.
- The design and this plan disagree on something not already settled in §0.
- `bun run build` fails for a reason inside owned files that the plan does not
  anticipate.
