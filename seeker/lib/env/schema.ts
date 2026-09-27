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
  NEXT_PUBLIC_KAMINO_REFERRER: base58.optional(),
  // Reserved; unused until Jupiter supports a referrer
  NEXT_PUBLIC_JUPITER_REFERRER: base58.optional(),
})

export const serverSchema = z.object({
  // Helius server key (not domain-restricted)
  SOLANA_RPC_URL: url,
  // Reserved for server token verification (execution spec)
  PRIVY_APP_SECRET: z.string().optional(),
  // Compat spike only
  SPIKE_WALLET_ADDRESS: base58.optional(),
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
