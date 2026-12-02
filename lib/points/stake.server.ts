import "server-only"

// The $CANTLE stake pool accounts points need (design §14.3 "Staking"):
// the pool, its token vault, and the CANTLE mint. null until both
// NEXT_PUBLIC_CANTLE_MINT and NEXT_PUBLIC_CANTLE_STAKE_POOL are set and the
// pool's mint matches the configured mint.
import { softBase58 } from "@/lib/fees/env-parse"
import { logWarn } from "@/lib/errors/redact"
import { getStakingClient } from "@/lib/staking/client.server"

let cached: {
  at: number
  value: { pool: string; vault: string; mint: string } | null
} | null = null
const TTL_MS = 60_000

export async function stakeAccounts(): Promise<{
  pool: string
  vault: string
  mint: string
} | null> {
  const pool = softBase58(
    process.env.NEXT_PUBLIC_CANTLE_STAKE_POOL,
    "NEXT_PUBLIC_CANTLE_STAKE_POOL"
  )
  const mint = softBase58(
    process.env.NEXT_PUBLIC_CANTLE_MINT,
    "NEXT_PUBLIC_CANTLE_MINT"
  )
  if (!pool || !mint) return null
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value
  try {
    const sp = await getStakingClient().getStakePool(pool)
    const value =
      sp.mint.toBase58() === mint
        ? { pool, vault: sp.vault.toBase58(), mint }
        : null
    if (!value)
      logWarn("points", "stake pool mint differs from NEXT_PUBLIC_CANTLE_MINT")
    cached = { at: Date.now(), value }
    return value
  } catch (err) {
    logWarn("points", "stake pool read failed:", err)
    return null
  }
}
