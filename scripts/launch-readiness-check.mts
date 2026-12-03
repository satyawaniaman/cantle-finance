#!/usr/bin/env bun
// Production launch readiness preflight. Prints variable names and boolean
// configuration facts only — never an env value, RPC URL, key, or address.
import { COMPANY } from "@/components/marketing/company"
import { isBase58Address } from "@/lib/fees/env-parse"
import { clientSchema, parseEnv, serverSchema } from "@/lib/env/schema"

let failures = 0
let warnings = 0

function pass(label: string, detail = ""): void {
  console.log(`✅ ${label}${detail ? ` — ${detail}` : ""}`)
}

function warn(label: string, detail = ""): void {
  warnings++
  console.log(`⚠️  ${label}${detail ? ` — ${detail}` : ""}`)
}

function fail(label: string, detail = ""): void {
  failures++
  console.log(`❌ ${label}${detail ? ` — ${detail}` : ""}`)
}

function report(label: string, ok: boolean, detail = ""): void {
  if (ok) pass(label, detail)
  else fail(label, detail)
}

function env(name: string): string | undefined {
  const value = process.env[name]
  return value === "" ? undefined : value
}

function feeBpsValid(name: string): boolean {
  const raw = env(name)
  if (!raw) return true
  return /^\d{1,3}$/.test(raw) && Number(raw) <= 100
}

let clientEnv: ReturnType<typeof parseEnv<typeof clientSchema>> | undefined
let serverEnv: ReturnType<typeof parseEnv<typeof serverSchema>> | undefined

try {
  clientEnv = parseEnv(clientSchema, process.env, "client")
  pass("client env schema parses")
} catch (error) {
  fail(
    "client env schema parses",
    error instanceof Error ? error.message : "unknown parse failure"
  )
}

try {
  serverEnv = parseEnv(serverSchema, process.env, "server")
  pass("server env schema parses")
} catch (error) {
  fail(
    "server env schema parses",
    error instanceof Error ? error.message : "unknown parse failure"
  )
}

const appEnv = env("NEXT_PUBLIC_APP_ENV")
report(
  "production app environment selected",
  appEnv === "production",
  appEnv ? `currently ${appEnv}` : "currently unset"
)

const browserRpc = env("NEXT_PUBLIC_SOLANA_RPC_URL")
const serverRpc = env("SOLANA_RPC_URL")
report(
  "browser and server Helius RPC keys are split",
  Boolean(browserRpc && serverRpc && browserRpc !== serverRpc),
  browserRpc && serverRpc && browserRpc === serverRpc
    ? "the same RPC URL is configured for both"
    : "compare equality only; values are never printed"
)

for (const [label, value] of [
  ["browser", browserRpc],
  ["server", serverRpc],
] as const) {
  report(
    `${label} RPC is not a devnet endpoint`,
    !value || !value.toLowerCase().includes("devnet")
  )
}

if (!env("NEXT_PUBLIC_SOLANA_RPC_FALLBACK_URL")) {
  warn("RPC fallback URL is unset", "GPA fallback is optional but recommended")
}

const privyId = env("NEXT_PUBLIC_PRIVY_APP_ID")
report(
  "Privy app id has the expected production shape",
  Boolean(privyId && privyId.length === 25),
  "length checked only"
)

if (!env("PRIVY_APP_SECRET")) {
  warn("PRIVY_APP_SECRET is unset", "reserved for server token verification")
}

const treasury = env("CANTLE_TREASURY")
if (!treasury) {
  fail("CANTLE_TREASURY is configured", "fees remain disabled while unset")
} else {
  report(
    "CANTLE_TREASURY is a 32-byte base58 address",
    isBase58Address(treasury)
  )
}

const multisig = env("CANTLE_MULTISIG")
if (!multisig) {
  warn("CANTLE_MULTISIG is unset", "Security page cannot display the multisig")
} else if (!isBase58Address(multisig)) {
  fail("CANTLE_MULTISIG is a 32-byte base58 address")
} else {
  pass("CANTLE_MULTISIG is a 32-byte base58 address")
}

for (const name of ["CANTLE_BORROW_FEE_BPS", "CANTLE_SWAP_FEE_BPS"] as const) {
  report(`${name} is unset or a valid 0-100 integer`, feeBpsValid(name))
}

if (!env("NEXT_PUBLIC_KAMINO_REFERRER")) {
  warn(
    "NEXT_PUBLIC_KAMINO_REFERRER is unset",
    "Kamino referral wiring stays inactive"
  )
}

if (!env("JUPITER_API_KEY")) {
  warn("JUPITER_API_KEY is unset", "public Jupiter rate limits are more likely")
}

report(
  "CHAINALYSIS_API_KEY is configured",
  Boolean(env("CHAINALYSIS_API_KEY")),
  "required for the production sanctions-screening claim"
)

if (!env("NEXT_PUBLIC_POSTHOG_KEY")) {
  warn("PostHog analytics are disabled", "NEXT_PUBLIC_POSTHOG_KEY is unset")
}

if (env("SPIKE_WALLET_ADDRESS") && appEnv === "production") {
  fail(
    "SPIKE_WALLET_ADDRESS is absent in production",
    "compat-spike-only variable"
  )
} else if (env("SPIKE_WALLET_ADDRESS")) {
  warn(
    "SPIKE_WALLET_ADDRESS is set outside production",
    "remove it before configuring the production environment"
  )
} else {
  pass("SPIKE_WALLET_ADDRESS is absent")
}

if (env("NEXT_PUBLIC_APP_HOSTNAME")) {
  warn(
    "retired NEXT_PUBLIC_APP_HOSTNAME is still set",
    "remove it from every environment"
  )
}

if (env("DATABASE_URL")) {
  warn(
    "DATABASE_URL is set while Rewards is cut from minimal launch",
    "verify this database is intentionally configured"
  )
}

const mockLegalName = "Cantle Labs Private Limited"
const mockAddress =
  "4th Floor, Block E, Connaught Place, New Delhi 110001, India"
report(
  "registered company details replace the mock entity",
  COMPANY.legalName !== mockLegalName && COMPANY.address !== mockAddress,
  "components/marketing/company.ts"
)
warn(
  "company mailboxes require manual confirmation",
  "ensure hello@, privacy@, and security@ are created and monitored"
)

if (!env("NEXT_PUBLIC_CANTLE_MINT") && !env("NEXT_PUBLIC_CANTLE_STAKE_POOL")) {
  pass("$CANTLE token and staking remain correctly gated pre-launch")
} else {
  warn(
    "$CANTLE token or stake-pool env is set",
    "verify these are intentional before exposing controls"
  )
}

if (!clientEnv || !serverEnv) {
  fail(
    "complete env parse coverage",
    "schema failures above must be fixed first"
  )
}

console.log(
  `\nlaunch readiness: ${failures} blocker(s), ${warnings} warning(s)`
)
process.exit(failures ? 1 : 0)
