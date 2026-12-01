# Handoff: bird-reference restyle (landing-refresh)

## What changed

The user supplied two reference images (an editorial fund site with
iridescent bands and a brand book with halftone/foil language) and asked
for the whole marketing website restyled in that register, keeping the
locked violet/light theme. Done on `landing-refresh` in
`/Users/amansatyawani/Desktop/cantle-landing`.

Commits:

- `f65d70b` — checkpoint of the pre-existing uncommitted Oct 13 WIP
  (Base UI radios, 44px targets, borrow-flow-mock, next-dev AGENTS.md
  rewrite). No new work, just preserved.
- `e2259c8` — the restyle itself.

## New kit primitives (`seeker/components/kit/`)

- `halftone.tsx` — decorative dot field: radial-gradient on an 11px grid,
  colour via `currentColor` so call sites pick a token (`text-primary/30`,
  `text-background/10`). `fade` masks toward an edge.
- `foil.tsx` — `Foil` (iridescent lavender→violet→deep-violet layer, all
  var(--token) stops) and `DarkStage` (near-black media panel with violet
  glows, holds light product mocks like the reference's photography).
- `square.tsx` — the rotated flat square accent near display type.

## Section API

`Section` gained `lede` — renders the reference's two-column section
header (heading left, lede right, baseline-aligned) on sm+. Display type
normalised to `font-medium tracking-tighter` everywhere.

## Per-block changes

- **Hero**: open editorial column (canvas card removed), 7xl headline,
  pill CTAs, stat row derived from the registry (`XSTOCKS.length`, 2
  venues, 0 custody — nothing typed that can go stale). BorrowFlowMock
  now sits on a DarkStage with a halftone edge.
- **Statement**: white 6xl billboard + squares (dark canvas removed).
- **Products**: lede header; feature card + halftone; rest are open
  hairline-top columns.
- **HowItWorks**: mocks framed on DarkStage panels; mono `Step 01–03`.
- **SupportedXstocks**: unified emblem wall — `gap-px` lattice over
  `bg-border`, cells lift to `bg-accent/40` on hover. Category headings
  dropped (names are descriptive); `isKaminoOnly` still derives the tag.
- **Principles**: mono indices added.
- **FAQ**: open item becomes a violet band via `data-open` on
  Base UI's accordion item (shared `ui/accordion` untouched — overrides
  are call-site attribute selectors; ink flips to primary-foreground).
- **ClosingCta + SiteFooter**: both end on the Foil band with halftone;
  footer wordmark cropped at the band's bottom edge, ink is
  `text-primary-foreground`.
- **Blog/about/404/legal/docs/whitepaper**: display-type pass, squares
  on blog index + about mark.
- **OG image**: wordmark + foil strip (literal hexes still confined to
  this sanctioned Satori file).
- **PillButton**: press scale 0.96.
- **OrbitScene**: faint halftone underlay added (additive only —
  `components/waitlist/**` belongs to the waitlist spec and was not
  touched).

## Not touched (ownership)

`app/globals.css`, `app/layout.tsx`, `components/ui/**`,
`components/waitlist/**`, `app/(waitlist)/**`, `app/api/**`, `lib/**`,
`proxy.ts`, `app/not-found.tsx` (root 404 — outside the marketing group).

## Gates

`bun run typecheck` ✓ · `bun run lint` ✓ · `bun run format` ✓ ·
`bun run build` ✓ (42 routes, all static pages generate). `bun test`
not run — no tx/risk/decimal logic touched.

## Follow-ups

- `components/marketing/company.ts` still holds mock company details —
  must be replaced before launch.
- Visual sign-off pending: user has the dev-server preview open.
