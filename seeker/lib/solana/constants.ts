// Shared Solana addresses and links. All addresses are base58 strings so both
// web3.js (`new PublicKey(...)`) and kit (`address(...)`) callers can use them.
// Replaces the Aeras `lib/jupiter/constants.ts` and the `@solana/spl-token`
// program-id imports.

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
export const USDC_DECIMALS = 6

export const TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
export const TOKEN_2022_PROGRAM_ID =
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
export const COMPUTE_BUDGET_PROGRAM_ID =
  "ComputeBudget111111111111111111111111111111"

export const SOLSCAN_TX_BASE = "https://solscan.io/tx/"
