# Cantle

Compare live borrow terms for tokenized stocks (xStocks) on Kamino and Jupiter
Lend, then borrow USDC on the protocol you pick. Web-first, Solana mainnet.
Domains: `cantlefinance.xyz` (marketing) and `app.cantlefinance.xyz` (app).

Cantle is a comparison layer only. It never moves or refinances a position
across protocols.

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
| `bun test` | Tests (tx and math code) |
| `bun run check:jupiter` / `check:kamino` | Live registry checks |
| `bun run spike:check` | Kamino + Jupiter SDK compat spike |

## Where things are

- Agent rules: `AGENTS.md`, `../.kiro/steering/`, `../.kiro/skills/`
- Current spec and progress: `../.kiro/specs/seeker-foundation/`
  (start with `STATUS.md`)
- Roadmap: `docs/roadmap.md`
- Integration notes: `docs/integrations/`
