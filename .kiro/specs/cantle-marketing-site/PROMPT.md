# Marketing agent — handoff package

> **Superseded (2026-10-29).** There is no separate marketing site. The
> steering exception this spec relied on, the user-owned paths, and the
> two-host routing are replaced by `.kiro/steering/single-app.md`; the theme
> is replaced by `.kiro/steering/design.md`. The pages it built are now
> content routes inside the one app. Kept for history only.

Paste section 1 verbatim into a fresh agent session. Sections 2+ are reference
material to paste as follow-ups if it asks.

Written by the Planner on 2026-10-06, after the theme lock (`0f5288e`,
`d87949e`) and the shared waitlist form (`3bc4e93`).

---

## 1. The prompt

You are building the **marketing site** for Cantle, a Solana app that lets
holders of tokenized stocks (xStocks) borrow USDC against them without
selling. Domain: `cantlefinance.xyz`. The repo folder is `seeker/` and spec
ids say `seeker-*` — those are legacy names, the product is Cantle.

**Workspace root:** `/Users/amansatyawani/Desktop/rwa-borrowing-solana`
**App root:** `/Users/amansatyawani/Desktop/rwa-borrowing-solana/seeker`

### Read first, in this order

1. `seeker/AGENTS.md`
2. `.kiro/steering/product.md` — what Cantle is, the launch tickers, non-goals
3. `.kiro/steering/design.md` — **the theme is locked; read before writing any CSS**
4. `.kiro/steering/marketing-app-split.md` — the hostname split and path ownership
5. `.kiro/steering/tech.md` — stack, conventions, directory layout
6. `seeker/app/globals.css` — the actual tokens (read-only for you)
7. `seeker/components/waitlist-form.tsx` — the waitlist form you'll reuse

### Your job

Build the `(marketing)` route group: a landing page and a blog, in **light
mode**, with the waitlist attached. Another agent is building the app
(`app.cantlefinance.xyz`) in parallel, in dark mode, from the same palette.

### Git: work on your own branch

Create `marketing` from `foundation` and commit there. The app agent is
actively committing to `foundation`, so do **not** commit to it — you'll
collide. Rebase onto `foundation` every few hours to pick up new shared UI
primitives. Never push to `main`, never force-push.

### Files you own

- `seeker/app/(marketing)/**` — create this folder; it doesn't exist yet
- `seeker/components/marketing/**` — your components
- `seeker/content/**` — blog content, if you go file-based
- `seeker/public/brand/**` — logo, OG images, brand assets

### Files you must NOT touch

`seeker/app/(app)/**`, `seeker/app/api/**`, `seeker/proxy.ts`,
`seeker/lib/**`, `seeker/components/ui/**`,
`seeker/components/waitlist-form.tsx`, `seeker/app/layout.tsx`,
`seeker/app/globals.css`, `seeker/next.config.ts`, `package.json`, `bun.lock`.

You may **read** any of them. If you need a change in one, stop and write it
up rather than editing — the app agent owns them and will conflict with you.

### One hard gotcha

`seeker/app/page.tsx` is a placeholder currently serving `/`. The moment you
create `app/(marketing)/page.tsx`, you **must delete `app/page.tsx` in the
same commit** — two pages resolving to `/` is a hard Next.js build error.
Verify with `bun run build` before committing that change.

### Theme: locked, light, don't re-derive

The palette was extracted from `app.0.xyz` and is already in `globals.css`.
Use semantic Tailwind utilities only — `bg-background`, `text-foreground`,
`text-muted-foreground`, `bg-primary`, `bg-accent`, `border-border`. **Never a
raw hex, never an arbitrary colour.** Your side is light (`:root`); you need
no `dark:` variants.

- `background` `#FFFFFF` · `foreground` `#0A0A0A` · `card`/`secondary`/`muted` `#F7F7F7`
- `primary` `#AA87FA` (brand violet) · `accent` `#EAE0FF` (pale lavender chip)
- **Text on violet is near-black, never white.** White on `#AA87FA` is ~2.8:1
  and fails contrast. Use `text-primary-foreground`.
- `muted-foreground` is neutral grey for secondary text — deliberately *not* violet.
- Radius: `--radius: 10px`. Buttons/inputs `rounded-lg`, chips `rounded-md`.
  Never `rounded-[Npx]`.
- Fonts: **Geist** (`font-sans`) and **Geist Mono** (`font-mono`) only. No
  serif — the locked theme has none. Do not add a `next/font` import.
- Any number on screen (APY, TVL, $ amounts) gets `font-mono tabular-nums`.

`.kiro/steering/design.md` lists four values deliberately corrected away from
the raw extraction. Don't "fix" them back.

### The waitlist: reuse, don't rebuild

```tsx
import { WaitlistForm } from "@/components/waitlist-form"
```

It styles itself from semantic tokens, so it already renders correctly on your
light surface. It handles validation, the honeypot, the `aria-live` status
region, and the pending state. **Do not fork it or write a second form** — two
forms means two validation rules drifting apart.

If the hero needs a different layout (inline input + big CTA), wrap or compose
around it. If you genuinely can't make it fit, write up what you need instead
of copying it.

It posts to `POST /api/waitlist` — already built, live, Postgres-backed.
Emails are stored in Postgres only and **must never** appear in a PostHog
event, a log line, or an error response.

### Analytics

Use `capture()` from `@/lib/analytics/client`. Catalog-first rule: an event
must exist in `EventMap` (`lib/analytics/events.ts`) before you call it. That
file belongs to the app agent — if you need a new event, add the entry (it's
additive, so it merges cleanly) and note it in your handoff. Never put an
email or any PII in event properties. Without a PostHog key the module
no-ops, so don't guard call sites.

### Accessibility is not optional

Visible `<label>` on every input. Errors set `aria-invalid` and are announced
in an `aria-live` region. Keyboard focus must stay visible. Never signal
meaning with colour alone.

### Commands and the quality gate

```
bun run dev           # dev server
bun run build         # production build
bun run typecheck     # tsc --noEmit
bun run lint          # eslint
bun run format        # prettier (run before every handoff)
```

`typecheck`, `lint`, and `format:check` must pass before you commit. Run
`bun run build` before any commit that adds or removes a route.

Code style: no semicolons, double quotes, ES5 trailing commas, kebab-case
filenames, `@/` imports (never deep relative paths across domains). Prettier
enforces it — just run it.

### Testing your pages locally

On plain `localhost:3000`, `/` serves the placeholder and your marketing
routes serve at their real paths. To exercise real hostname routing:

```bash
curl -H "Host: cantlefinance.xyz" http://localhost:3000/
```

Don't edit `proxy.ts` to make testing easier.

### Deliverables

1. **Landing page** — what Cantle does, who it's for, the
   comparison-across-protocols angle, waitlist CTA. Launch tickers and the
   "Kamino only" tag rule are in `product.md`; derive the list from
   `lib/jupiter/xstocks.ts` rather than hardcoding it.
2. **Blog** — index + post pages. Keep it file-based (MDX in `content/blog/`
   or similar). If MDX needs a dependency, **stop and ask** — you can't edit
   `package.json`.
3. **Brand assets** — logo and OG image in `public/brand/`.
4. Responsive and accessible. Mobile matters; most launch traffic is mobile.

### Reporting

Write a handoff to
`.kiro/specs/cantle-marketing-site/handoffs/<task>.md` covering: files
changed, gate results, deviations, and anything you need from the app agent.

Start by proposing the landing-page structure and the blog approach before
building. Don't ask about colour or copy minutiae — the theme is locked and
you have the product docs.

---

## 2. Boundary map

| Path | Owner | Note |
|---|---|---|
| `app/(marketing)/**` | **marketing** | doesn't exist yet |
| `components/marketing/**` | **marketing** | |
| `content/**`, `public/brand/**` | **marketing** | |
| `app/(app)/**` | app agent | dark surface |
| `components/ui/**` | app agent | shared shadcn primitives |
| `components/waitlist-form.tsx` | app agent | shared, consumed by both |
| `lib/**`, `app/api/**` | app agent | |
| `proxy.ts`, `next.config.ts`, `app/layout.tsx`, `globals.css` | app agent | routing + theme |
| `package.json`, `bun.lock` | app agent | all dependency requests route here |

Split by *route group*, not file type — which is why both agents run without a
lock.

## 3. The waitlist API contract

`POST /api/waitlist`, `content-type: application/json` required.

```json
{ "email": "someone@example.com", "website": "" }
```

`website` is a honeypot — hidden from humans; if filled, the server returns
`200` and stores nothing.

| Status | Body | Meaning |
|---|---|---|
| `200` | `{"ok":true}` | stored, **or** already on the list, **or** honeypot — intentionally indistinguishable |
| `400` | `{"ok":false}` | not JSON, malformed email, or over 254 chars |
| `500` | `{"ok":false}` | database failure |

Email is trimmed and lowercased before storage, so `Foo@Bar.com` and
`foo@bar.com` are one signup. Duplicates are idempotent via
`ON CONFLICT DO NOTHING`. Verified: two identical POSTs → two `200`s →
exactly one row.

## 4. Theme quick card

```
background        #FFFFFF
foreground        #0A0A0A
card/secondary    #F7F7F7
primary           #AA87FA   <- text on this is NEAR-BLACK
accent            #EAE0FF   <- with violet text (accent-foreground)
muted-foreground  neutral grey (NOT violet)
border/input      light hairline
radius            10px (rounded-lg = buttons, inputs)
fonts             Geist + Geist Mono. No serif.
numbers           font-mono tabular-nums
spacing           8px scale
sm breakpoint     600px
```

## 5. Risks worth pre-empting

- **The `/` collision.** Highest-probability break. `app/page.tsx` must die in
  the same commit that adds `app/(marketing)/page.tsx`.
- **MDX needs a dependency.** The marketing agent can't touch `package.json`.
  Expect one request; route it to the app agent for a pinned add.
- **Shared primitives.** The shadcn batch (table, card, input, dialog, tabs,
  badge, skeleton…) lands on app day 1. If marketing branches before that, it
  should rebase rather than hand-roll its own.
- **`globals.css` is closed again.** The theme lock was a one-time carve-out.
  Neither agent edits it now; a genuinely missing token escalates to the
  Planner.
