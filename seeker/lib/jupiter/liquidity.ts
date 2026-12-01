// Jupiter Lend's liquidity layer (design §9.4, §28 U18). Pure.
//
// The owner of the token accounts that hold vault collateral, vault USDC
// and Earn deposits. Points classification reads venue-side deltas from
// accounts with this owner (§14.3). Pinned on 2026-10-30 by
// `bun run check:jupiter --discover-authority`: the non-wallet owner of the
// TSLAx and USDC token balance entries in the four most recent successful
// vault-77 operate transactions was this address in every one.
// `check:jupiter` asserts its token accounts exist for each registered mint.
export const JUPITER_LIQUIDITY_AUTHORITY =
  "7s1da8DduuBFqGra5bJBjpnvL5E9mGzCuMk1Qkh4or2Z"
