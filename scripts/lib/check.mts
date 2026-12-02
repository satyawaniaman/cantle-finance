// Shared assertion helper for scripts/*-check.mts live checks.
//
//   import { check, finish } from "./lib/check.mjs"
//
// Import with the `.mjs` specifier: tsc maps it to this `.mts` file, and bun
// resolves it too. An extensionless or `.mts` specifier fails typecheck.
//   check("USDC reserve present", !!usdc, usdc?.address)
//   finish()
//
// Every check prints one line. `finish()` prints a summary and exits 1 if any
// check failed, so CI and humans both see a non-zero exit on mismatch. Env
// vars come from bun's automatic `.env.local` loading; no dotenv needed.

let failures = 0
let total = 0

/** Records one assertion and prints a ✅/❌ line. Returns `ok`. */
export function check(label: string, ok: boolean, detail = ""): boolean {
  total++
  if (!ok) failures++
  console.log(`${ok ? "✅" : "❌"} ${label}${detail ? ` — ${detail}` : ""}`)
  return ok
}

/** Number of failed checks so far. */
export function failureCount(): number {
  return failures
}

/** Prints the summary and exits: 0 when every check passed, 1 otherwise. */
export function finish(): never {
  console.log(
    failures === 0
      ? `\nAll ${total} check(s) passed.`
      : `\n${failures} of ${total} check(s) failed.`
  )
  process.exit(failures ? 1 : 0)
}
