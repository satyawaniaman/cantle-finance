// Client env. Every read is a literal `process.env.NEXT_PUBLIC_*` access,
// because Next only inlines literal accesses into the browser bundle. Don't
// replace these with a loop or destructuring.
import { clientSchema, parseEnv } from "@/lib/env/schema"

export const clientEnv = parseEnv(
  clientSchema,
  {
    NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
    NEXT_PUBLIC_PRIVY_APP_ID: process.env.NEXT_PUBLIC_PRIVY_APP_ID,
    NEXT_PUBLIC_SOLANA_RPC_URL: process.env.NEXT_PUBLIC_SOLANA_RPC_URL,
    NEXT_PUBLIC_SOLANA_RPC_FALLBACK_URL:
      process.env.NEXT_PUBLIC_SOLANA_RPC_FALLBACK_URL,
    NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
    NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
    NEXT_PUBLIC_KAMINO_REFERRER: process.env.NEXT_PUBLIC_KAMINO_REFERRER,
    NEXT_PUBLIC_JUPITER_REFERRER: process.env.NEXT_PUBLIC_JUPITER_REFERRER,
    NEXT_PUBLIC_CANTLE_MINT: process.env.NEXT_PUBLIC_CANTLE_MINT,
    NEXT_PUBLIC_CANTLE_STAKE_POOL: process.env.NEXT_PUBLIC_CANTLE_STAKE_POOL,
  },
  "client"
)
