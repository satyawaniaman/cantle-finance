import "server-only"

// The swap platform fee account (solana-tx-rules.md "Swap platform fee"):
// the treasury ATA of the output mint, or null when the treasury is unset,
// the swap fee is 0, or that ATA is missing, frozen or blocked. Null means
// "quote with no platform fee", never an error.
import { getFeeConfig } from "@/lib/fees/config.server"
import { tokenProgramId } from "@/lib/solana/ata"
import { getServerConnection } from "@/lib/solana/connection.server"
import type { SwapToken } from "@/lib/swap/tokens"

export async function swapFeeAccount(
  output: SwapToken
): Promise<{ feeBps: number; feeAccount: string | null }> {
  const fees = await getFeeConfig(getServerConnection())
  if (fees.swapFeeBps <= 0) return { feeBps: 0, feeAccount: null }
  const feeAccount = fees.feeAtaFor(
    output.mint,
    tokenProgramId(output.tokenProgram)
  )
  return { feeBps: feeAccount ? fees.swapFeeBps : 0, feeAccount }
}
