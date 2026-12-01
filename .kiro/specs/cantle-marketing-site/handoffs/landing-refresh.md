## Handoff landing-refresh

Spec: `cantle-marketing-site` (design-elevation pass on top of the shipped
marketing site). Branch: `landing-refresh` (verified at start and at finish;
nothing committed to `foundation` or `marketing`, nothing pushed, no rebase,
no force-push). Every `bun` command ran from `seeker/`. Dev server on
`localhost:3000` was already running and was left alone.

This pass is a **reskin, not a re-architecture.** The brief was to elevate the
existing marketing site to a best-in-class bar — Umbra-tier: confident,
editorial, motion-rich, premium. The technical side (waitlist flow, API,
session/cookie/rate-limit, non-enumerating security) was done and was
**not** touched.

### Commits, in order (five, on `landing-refresh` over `585d09d`)

| # | SHA | Message |
|---|---|---|
| C1 | `f7dfb9a` | `feat(marketing): split hero with the orbit scene and staggered reveals` |
| C2 | `a67f891` | `feat(marketing): rebuild how-it-works as a numbered rail with live visuals` |
| C3 | `d3d6e23` | `feat(marketing): comparison surface, reveals, and closing CTA polish` |
| C4 | `70e32bc` | `feat(marketing): scroll-progress indicator in the floating header` |
| C5 | `c673fbb` | `feat(marketing): editorial blog index, richer post cards, branded 404` |

Everything staged by name. No `git add -A` / `git add .`. `seeker/AGENTS.md`
is modified in the working tree but **deliberately uncommitted** (the next dev
rewrites it) — it is the only dirty path.

### Files changed (all inside ownership)

**Created:**
```
seeker/components/kit/scroll-reveal.tsx        # below-fold viewport entrance
seeker/components/marketing/scroll-progress.tsx # header scroll indicator
```

**Edited:**
```
seeker/components/marketing/hero.tsx              # split hero, orbit scene, stagger
seeker/components/marketing/how-it-works.tsx      # numbered rail + live visuals
seeker/components/marketing/what-we-compare.tsx   # comparison surface w/ skeletons
seeker/components/marketing/supported-xstocks.tsx # reveals + hover state
seeker/components/marketing/principles.tsx        # wrapped in ScrollReveal
seeker/components/marketing/waitlist-band.tsx     # reveal + CTA lift
seeker/components/marketing/site-header.tsx       # relative/overflow + progress
seeker/components/marketing/post-card.tsx         # editorial byline + stretched link
seeker/app/(marketing)/blog/page.tsx              # editorial index header
seeker/app/(marketing)/not-found.tsx              # branded 404
```

No file outside `app/(marketing)/**`, `components/marketing/**`, or
`components/kit/**` was created, edited, renamed, deleted, staged, checked
out, restored, or stashed.

### Done_Gate

Baseline recorded on the untouched tree first; no pre-existing failures.

| Gate | Result |
|---|---|
| `bun run typecheck` | ✅ exit 0 |
| `bun run lint` | ✅ exit 0 |
| `bun run format:check` | ✅ "All matched files use Prettier code style!" |
| `bun test` | ✅ **208 pass / 0 fail**, 20604 expect() calls, 17 files |
| `bun run build` | ✅ exit 0 |

Final route table: `/` `○` static, `/blog` `○` static, both posts `●` SSG via
`generateStaticParams`, `/waitlist` and all `/api/waitlist/*` `ƒ` dynamic.
The static/dynamic split is unchanged from the prior handoff — nothing I did
moved a route across that line.

### Verified by execution (screenshots + measurements)

Drove the site two ways: a cached `chrome-headless-shell` binary for static
captures, and `playwright-core` (see Dependencies) driving **Google Chrome for
Testing** for interactive scroll / CLS / reduced-motion checks. Screenshots in
`/tmp/cantle-shots/`.

- **No horizontal overflow** at 320 / 375 / 768 / 1280 on `/`, `/blog`, and a
  post — `scrollWidth === innerWidth` in every measurement.
- **CLS = 0** at 320 / 375 / 768 / 1280 on `/`, measured via a
  `PerformanceObserver("layout-shift")` injected before load and read after
  scroll. The split hero and ScrollReveal entrances cause **zero** layout
  shift: reveals use `opacity`/`transform` only, and initial styles are in the
  markup so nothing re-lays-out.
- **Reduced-motion emulation** (`prefers-reduced-motion: reduce`): every
  ScrollReveal / ScrollProgress / OrbitScene / FloatingChips collapses to a
  plain static render. Verified **0 elements hidden** (no `opacity: 0` left
  applied) and no overflow — content-first is preserved, nothing is gated
  behind motion.
- **Above-fold hero** is 806px at 1280 and fits a 900px fold with zero gap to
  the next section (measured, not eyeballed).
- Reviewed full-page and per-section captures at all four widths by eye.

### Design decisions (the POV)

- **Hero → split layout.** Left: staggered CSS-Reveal headline ("…the stocks
  you *already* hold."), lede naming both protocols via `PROTOCOL_LABELS`,
  primary-then-outline pill CTAs, and a featured-ticker strip (3 derived
  logos + a `<Num>` count note). Right: the existing `OrbitScene`, so the
  product story is the first impression, not a wall of text.
- **How-it-works → numbered rail** (not icon cards). Three steps, each with a
  mono number badge and an explanatory `aria-hidden` visual built from the
  ticker registry / protocol labels — no hand-typed symbols or protocol names.
- **What-we-compare → a real comparison surface.** Per-protocol cards with a
  violet basis marker, a "Live at launch" chip, and a `<dl>` of metric rows
  whose values are honest `PendingValue` skeleton bars (pulse, reduced-motion
  safe, `sr-only` text) instead of em-dashes. No numeric props — nothing is
  estimated.
- **Editorial blog index** — eyebrow, balanced headline, lede, and post rows
  with the date as a byline above the title and a stretched-link title.
- **Scroll-progress bar** in the floating header pill, driven by
  `scrollYProgress` on the compositor (no per-frame re-render); removed
  entirely under reduced motion.

### Data is derived, never hardcoded

Ticker logos/symbols come from `lib/jupiter/xstocks.ts` (`XSTOCKS`,
`isKaminoOnly`, category groupings). Protocol names come from
`components/marketing/protocols.ts` (`PROTOCOL_LABELS`, `PROTOCOL_ORDER`).
No literal "Kamino" / "Jupiter Lend" string and no hand-typed symbol appears
in any marketing component. All numerals render through `<Num>`
(`font-mono tabular-nums`). Text on primary stays near-black, never white;
only semantic tokens, no raw hex outside `opengraph-image.tsx` /
`public/brand/*.svg` (Satori/SVG can't resolve theme tokens — the standing
exception).

### Deliberately NOT touched

- **The entire waitlist flow and API** — `lib/waitlist/**`,
  `app/api/waitlist/**`, all session/cookie/rate-limit logic, and the
  non-enumerating security behavior. Untouched, byte for byte.
- **The waitlist screens themselves** (`app/(waitlist)/**`,
  `components/waitlist/**`). I read them and judged them already premium —
  they reuse the verified `Reveal` / `Eyebrow` / `PillButton` / `CodeCells`
  primitives and the split layout. Re-skinning them would have been churn, so
  they were left as-is.
- `proxy.ts`, `app/(app)/**`, `lib/**` (read-only: `xstocks`/`protocols`),
  `package.json`, `bun.lock`, `globals.css` tokens, root layout. **None
  edited.**

### Deviations / flags

1. **Root-level unmatched URLs render the app agent's unstyled root
   `not-found.tsx`.** `/blog/does-not-exist` correctly renders my branded
   marketing `app/(marketing)/not-found.tsx` (it catches `notFound()` thrown
   in the group), but `/nonexistent-page` falls through to the **root**
   `app/not-found.tsx`, which is outside marketing ownership and follows
   `prefers-color-scheme` (can render dark on a forced-light host). This is a
   **request to the app agent**, matching request 5 in the prior handoff.
2. **No `/docs` route exists in this worktree.** The brief's elevation order
   mentioned "blog → docs", but there is no docs surface here — `/blog` and
   the landing sections are the whole public narrative. Nothing to elevate.
3. **The waitlist code-entry screen was verified by primitive-reuse, not by a
   live submission.** Driving the real form (fill email → Send code) would
   send a real verification email via Resend and write a row to the shared
   Neon waitlist database; that action was (correctly) denied. The code screen
   reuses already-verified kit primitives, so it was confirmed visually
   coherent without a live write. **No live waitlist submission was made.**
4. **`principles.tsx` JSX nesting was normalized by `bun run format`** after
   the manual ScrollReveal wrap; structure re-verified after. Cosmetic only.
5. **A skeleton-bar contrast fix**: `PendingValue` bars use
   `bg-foreground/10`, not `bg-muted` — `bg-muted` on `bg-background` rows was
   nearly invisible (confirmed in a screenshot).

### Dependencies

**None added to the project.** `package.json` and `bun.lock` were never
opened for writing. For browser automation, `playwright-core@1.49.1` was
installed into **`/tmp/pw-driver`** (a scratch dir outside the repo) purely to
drive the already-installed Chrome for Testing for scroll/CLS/reduced-motion
checks. It is not a project dependency, is not imported by any source, and
`/tmp` is outside the tree so `tsc` / `eslint` / `prettier` never see it. The
static screenshots used the already-cached `chrome-headless-shell` binary.

### Requests for the app agent — their files, not fixed here

1. **Brand the root `app/not-found.tsx`** (request 5 from the prior handoff,
   still open). Marketing's 404 is branded; the root one is not, and it is the
   boundary for any URL that matches no route at all.
2. Prior handoff's requests stand unchanged: `proxy.ts` app-host passthrough
   of marketing routes (req 1), `waitlist_joined` source derivation (req 2),
   and moving `PrivyAuthProvider` / `QueryClientProvider` out of root
   `Providers` into `app/(app)/layout.tsx` (req 4 — still causes ~23 Privy
   console lines on every marketing page).

### What a follow-up should tackle next

- **Brand the root 404** (above) — the one remaining un-premium surface.
- **Add a real USDC logo asset** under `public/brand/` if the orbit scene or
  hero should show a genuine mark instead of the `$` disc.
- **Visually inspect the OG card** at `/opengraph-image-pwu6ef` — carried over
  from the prior handoff; it builds and serves as a 1200×630 PNG but nobody
  has eyeballed the rendered card.
- **Apply `ScrollReveal` to any future sections** — it's now the standard
  below-fold entrance; keep using it rather than inventing new motion.
- If a **`/docs`** surface is added later, bring it to the same editorial bar
  (eyebrow + balanced headline + derived data + reveals).
