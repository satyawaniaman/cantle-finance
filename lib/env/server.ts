import "server-only"

// Server env. Importing this from a client module fails `next build`.
// Scripts and tests must not import this file; they call
// `parseEnv(serverSchema, process.env, "server")` directly.
import { parseEnv, serverSchema } from "@/lib/env/schema"
import { registerSecretStrings } from "@/lib/errors/redact"

export const serverEnv = parseEnv(
  serverSchema,
  {
    SOLANA_RPC_URL: process.env.SOLANA_RPC_URL,
    PRIVY_APP_SECRET: process.env.PRIVY_APP_SECRET,
    SPIKE_WALLET_ADDRESS: process.env.SPIKE_WALLET_ADDRESS,
    DATABASE_URL: process.env.DATABASE_URL,
    CANTLE_TREASURY: process.env.CANTLE_TREASURY,
    CANTLE_MULTISIG: process.env.CANTLE_MULTISIG,
    CANTLE_BORROW_FEE_BPS: process.env.CANTLE_BORROW_FEE_BPS,
    CANTLE_SWAP_FEE_BPS: process.env.CANTLE_SWAP_FEE_BPS,
    CHAINALYSIS_API_KEY: process.env.CHAINALYSIS_API_KEY,
    JUPITER_API_KEY: process.env.JUPITER_API_KEY,
    COINGECKO_API_KEY: process.env.COINGECKO_API_KEY,
    COINGECKO_API_BASE_URL: process.env.COINGECKO_API_BASE_URL,
    CRON_SECRET: process.env.CRON_SECRET,
  },
  "server"
)

// Every log line and dynamic error text runs through redactSecrets
// (lib/errors/redact.ts). The RPC URLs carry Helius keys in their query
// string; the API keys and secrets are registered too in case a library
// echoes one.
registerSecretStrings([
  serverEnv.SOLANA_RPC_URL,
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL,
  process.env.NEXT_PUBLIC_SOLANA_RPC_FALLBACK_URL,
  serverEnv.DATABASE_URL,
  serverEnv.PRIVY_APP_SECRET,
  serverEnv.CHAINALYSIS_API_KEY,
  serverEnv.JUPITER_API_KEY,
  serverEnv.COINGECKO_API_KEY,
  serverEnv.CRON_SECRET,
])
