#!/usr/bin/env bun
// Live registry drift check. The implementation lives in the sync script so
// the check compares exactly the same generated output the sync would write.
import { spawnSync } from "node:child_process"

const result = spawnSync(
  process.execPath,
  ["scripts/stocks-registry-sync.mts", "--check"],
  { stdio: "inherit", cwd: new URL("..", import.meta.url).pathname }
)
process.exit(result.status ?? 1)
