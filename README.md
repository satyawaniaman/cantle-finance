# Cantle Finance

A non-custodial Solana lending and tokenized-stock trading app at
`cantlefinance.xyz`. Lend and borrow on Kamino (xStocks and Main markets) and
Jupiter Lend, swap through Jupiter, trade verified multi-issuer tokenized
stocks, and stake $CANTLE. Cantle writes no smart contracts: every action is a
transaction built with the venue's own SDK or API and signed in your wallet.

You pick the venue. Cantle never moves or refinances a position across
protocols on its own.

## Setup

```bash
bun install
cp .env.example .env.local   # fill in keys; never commit .env.local
bun run dev
```

## Commands

| Command | What it does |
|---|---|
| `bun run dev` | Dev server |
| `bun run build` | Production build |
| `bun run typecheck` | `tsc --noEmit` |
| `bun run lint` | ESLint |
| `bun run format` / `format:check` | Prettier |
| `bun test` | Tests (tx, fee, and math code) |
| `bun run check:jupiter` / `check:kamino` | Live registry checks |
| `bun run check:launch` | Production env/readiness preflight (prints no secrets) |
| `bun run spike:check` | Kamino + Jupiter SDK compat spike |
| `bun run migrate:*` | Database migrations. ⚠ They write to the database `DATABASE_URL` points at, which may be production. Ask first. |

## Repository layout

The Next.js application lives at the repository root. There is no nested app
folder.

- `app/` — routes, layouts, pages, and API handlers
- `components/` — shared product and marketing UI
- `lib/` — domain logic, venue adapters, transaction builders, and tests
- `scripts/` — live checks, simulations, and unsigned-transaction ops scripts
- `docs/` — roadmap, product vision, and integration runbooks
- `.kiro/` — steering rules, implementation specs, task cards, and handoffs
- `.github/` — CI

Legacy `seeker-*` spec IDs remain only as historical spec identifiers. The
application and package are named Cantle.

## Where things are

- Agent rules: `AGENTS.md`, `.kiro/steering/`, `.kiro/skills/`
- Specs and release evidence: `.kiro/specs/`
- Roadmap: `docs/roadmap.md`; public claims: `docs/product-vision.md`
- Integration notes: `docs/integrations/`

## Hackathon review notes

This repository preserves the accurate commit history. The tokenized-stock
work completed during the December 1–15 window is documented in
`.kiro/specs/solana-stocks/handoffs/`, especially the Wave 4 release evidence
in `4.3.md` and `4.4.md`.
