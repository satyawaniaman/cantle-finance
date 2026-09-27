import "server-only"

// Server env. Importing this from a client module fails `next build`.
// Scripts and tests must not import this file; they call
// `parseEnv(serverSchema, process.env, "server")` directly.
import { parseEnv, serverSchema } from "@/lib/env/schema"

export const serverEnv = parseEnv(
  serverSchema,
  {
    SOLANA_RPC_URL: process.env.SOLANA_RPC_URL,
    PRIVY_APP_SECRET: process.env.PRIVY_APP_SECRET,
    SPIKE_WALLET_ADDRESS: process.env.SPIKE_WALLET_ADDRESS,
  },
  "server"
)
