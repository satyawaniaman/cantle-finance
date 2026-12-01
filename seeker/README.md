# Cantle

A non-custodial Solana lending app at `cantlefinance.xyz`. Lend and borrow on
Kamino (xStocks and Main markets) and Jupiter Lend, swap through Jupiter, earn
points, and stake $CANTLE. Cantle writes no smart contracts: every action is a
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
| `bun run spike:check` | Kamino + Jupiter SDK compat spike |
| `bun run migrate:*` | Database migrations. ⚠ They write to the database `DATABASE_URL` points at, which may be production. Ask first. |

## Where things are

- Agent rules: `AGENTS.md`, `../.kiro/steering/`, `../.kiro/skills/`
- Specs: `../.kiro/specs/`
- Roadmap: `docs/roadmap.md`; public claims: `docs/product-vision.md`
- Integration notes: `docs/integrations/`
