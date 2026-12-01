// The fee configuration every builder and preview reads (design §12.2).
// Pure type, so lib/markets/types.ts never imports a server module;
// lib/fees/config.server.ts builds it.

export interface FeeConfig {
  /** CANTLE_TREASURY when it is a valid 32-byte base58 address, else null. */
  treasury: string | null
  /** 0 when disabled (treasury unset, or CANTLE_BORROW_FEE_BPS invalid). */
  borrowFeeBps: number
  /** 0 when disabled (treasury unset, or CANTLE_SWAP_FEE_BPS invalid). */
  swapFeeBps: number
  /**
   * The treasury's fee ATA for `mint`, or null when the fee is disabled for
   * that mint: no treasury, the ATA is missing or frozen, or a Token-2022
   * mint has a blocking extension. Always null when `treasury` is null.
   */
  feeAtaFor(mint: string, tokenProgram: string): string | null
}
