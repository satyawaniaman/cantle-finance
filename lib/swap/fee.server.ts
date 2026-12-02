import "server-only"

// The swap platform fee account (solana-tx-rules.md "Swap platform fee"):
// the treasury ATA of the direction-aware fee mint, or null when the treasury is unset,
// the swap fee is 0, or that ATA is missing, frozen or blocked. Null means
// "quote with no platform fee", never an error.
import { getFeeConfig } from "@/lib/fees/config.server"
import { tokenProgramId } from "@/lib/solana/ata"
import { getServerConnection } from "@/lib/solana/connection.server"
import type { SwapToken } from "@/lib/swap/tokens"

export async function swapFeeAccount(
  input: SwapToken,
  output: SwapToken
): Promise<{ feeBps: number; feeAccount: string | null }> {
  const fees = await getFeeConfig(getServerConnection())
  if (fees.swapFeeBps <= 0) return { feeBps: 0, feeAccount: null }
  // Locked stock-fee rule: buys collect in the input cash mint, sells in the
  // output cash mint. Ordinary token→token and stock→stock edge pairs retain
  // the output-mint fallback and cleanly disable when that ATA is absent.
  const feeToken = output.stock && !input.stock ? input : output
  const feeAccount = fees.feeAtaFor(
    feeToken.mint,
    tokenProgramId(feeToken.tokenProgram)
  )
  return { feeBps: feeAccount ? fees.swapFeeBps : 0, feeAccount }
}
