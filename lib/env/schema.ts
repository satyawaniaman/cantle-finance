// Pure env schemas and parser. Importable anywhere (tests, scripts, client,
// server). Never reads process.env itself; callers pass the source object.
import { z } from "zod"

const url = z.url()
const base58 = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/, {
  message: "expected a base58 address",
})

export const clientSchema = z.object({
  NEXT_PUBLIC_APP_ENV: z
    .enum(["development", "preview", "production"])
    .default("development"),
  NEXT_PUBLIC_PRIVY_APP_ID: z.string().min(1),
  // Helius browser key (domain-allowlisted)
  NEXT_PUBLIC_SOLANA_RPC_URL: url,
  // GPA fallback only, see program-accounts
  NEXT_PUBLIC_SOLANA_RPC_FALLBACK_URL: url.optional(),
  // Absent → analytics no-op
  NEXT_PUBLIC_POSTHOG_KEY: z.string().optional(),
  NEXT_PUBLIC_POSTHOG_HOST: url.default("https://us.i.posthog.com"),
  // Soft: validated by softBase58 at use, so a bad value disables the
  // referrer instead of failing the boot.
  NEXT_PUBLIC_KAMINO_REFERRER: z.string().optional(),
  // Reserved; unused until Jupiter supports a referrer
  NEXT_PUBLIC_JUPITER_REFERRER: base58.optional(),
  // Soft: $CANTLE mint and Streamflow stake pool. Unset or invalid → the
  // token page shows launch details and no controls.
  NEXT_PUBLIC_CANTLE_MINT: z.string().optional(),
  NEXT_PUBLIC_CANTLE_STAKE_POOL: z.string().optional(),
})

export const serverSchema = z.object({
  // Helius server key (not domain-restricted)
  SOLANA_RPC_URL: url,
  // Reserved for server token verification (execution spec)
  PRIVY_APP_SECRET: z.string().optional(),
  // Compat spike only
  SPIKE_WALLET_ADDRESS: base58.optional(),
  // Postgres (Neon) for Rewards points. Optional: the app boots without it
  // and Rewards is disabled.
  DATABASE_URL: url.optional(),
  // Soft variables below: plain optional strings here, validated where they
  // are used (lib/fees/env-parse.ts), so a bad value disables its feature
  // with a warning naming the variable and never fails the boot.
  // Fee owner (Squads vault). Unset or invalid → every Cantle fee is off.
  CANTLE_TREASURY: z.string().optional(),
  // Squads multisig account, display only.
  CANTLE_MULTISIG: z.string().optional(),
  // Origination fee in bps, 0–100 (default 10).
  CANTLE_BORROW_FEE_BPS: z.string().optional(),
  // Swap platform fee in bps, 0–100 (default 20).
  CANTLE_SWAP_FEE_BPS: z.string().optional(),
  // Chainalysis sanctions API. Unset → screening skipped with a warning.
  CHAINALYSIS_API_KEY: z.string().optional(),
  // `x-api-key` for api.jup.ag.
  JUPITER_API_KEY: z.string().optional(),
  COINGECKO_API_KEY: z.string().optional(),
  COINGECKO_API_BASE_URL: url.default("https://pro-api.coingecko.com/api/v3"),
  // Bearer secret for the points reconcile cron. Unset → the cron is off.
  CRON_SECRET: z.string().optional(),
})

export type ClientEnv = z.infer<typeof clientSchema>
export type ServerEnv = z.infer<typeof serverSchema>

/**
 * Parses `source` against `schema`. Empty strings are treated as unset, so a
 * copied `.env.example` with blank values behaves like missing variables.
 *
 * Throws `Invalid <label> env: NAME (reason), NAME2 (reason)` listing every
 * failing variable by name.
 */
export function parseEnv<T extends z.ZodType>(
  schema: T,
  source: Record<string, string | undefined>,
  label: "client" | "server"
): z.infer<T> {
  const normalized: Record<string, string | undefined> = {}
  for (const [key, value] of Object.entries(source)) {
    normalized[key] = value === "" ? undefined : value
  }

  const result = schema.safeParse(normalized)
  if (result.success) return result.data

  // One entry per failing key, keeping the first reason reported for it.
  const failures = new Map<string, string>()
  for (const issue of result.error.issues) {
    const name = issue.path.length > 0 ? issue.path.join(".") : "(root)"
    if (!failures.has(name)) failures.set(name, issue.message)
  }
  const list = [...failures]
    .map(([name, reason]) => `${name} (${reason})`)
    .join(", ")
  throw new Error(`Invalid ${label} env: ${list}`)
}
