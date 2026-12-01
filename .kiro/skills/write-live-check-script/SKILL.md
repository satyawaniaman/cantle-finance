---
name: write-live-check-script
description: The scripts/*-check.mts pattern for verifying a local registry against a live API or on-chain state, with a non-zero exit on mismatch.
---

# Write a live-check script

## When to use

Use this when Cantle needs to verify that a local registry (xstocks, Kamino
reserves, Jupiter vaults, or a future one) still matches live chain or API
state — anything that can silently drift out of sync with an external
source of truth.

## Steps

1. **Name it `scripts/<name>-check.mts`** and register a `check:<name>`
   script in `package.json` (only the card that owns `package.json` in this
   Wave adds the script entry; propose it in your handoff otherwise).
2. **Load env with `parseEnv`,** not `lib/env/server.ts`. Scripts run outside
   Next's `react-server` condition, so `import "server-only"` throws there.
   Call `parseEnv(serverSchema, process.env, "server")` directly. bun loads
   `.env.local` automatically — no dotenv package needed.
3. **Use `scripts/lib/check.mts`'s helpers:**
   `check(label, ok, detail)` records a pass/fail line and increments a
   failure counter on failure; `finish()` calls
   `process.exit(failures ? 1 : 0)`.
4. **Fetch live data** (a REST API or an RPC call) and compare it against the
   local registry/constant. Assert both shape (expected keys/fields present)
   and value (addresses, decimals, mints match).
5. **Call `check(...)` for every assertion**, including one line per mismatch
   found (e.g. one line per Launch_Ticker missing from the registry), so a
   single run reports every problem, not just the first.
6. **Call `finish()` once, at the end**, after all checks have run.

## Skeleton

```ts
#!/usr/bin/env bun
import { serverSchema, parseEnv } from "../lib/env/schema"
import { check, finish } from "./lib/check"

parseEnv(serverSchema, process.env, "server")

const res = await fetch("https://api.example.com/live-data")
const data = await res.json()

check("api responded", res.ok, `status ${res.status}`)

for (const entry of REGISTRY) {
  const live = data.find((d) => d.id === entry.id)
  check(`${entry.id} exists in live data`, !!live)
  check(`${entry.id} mint matches`, live?.mint === entry.mint, `${live?.mint} vs ${entry.mint}`)
}

finish()
```
