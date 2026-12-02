// Pure active-wallet resolver. No Privy import, so bun can test it directly.
//
// Cantle is external-first: an external wallet (Phantom, Solflare, Backpack)
// is the primary signer, and the Privy embedded wallet is the fallback for
// email/social users who have no external wallet connected. This is a
// deliberate change from Aeras, which was embedded-only.

export type WalletKind = "external" | "embedded"

export interface PickedWallet<W> {
  wallet: W
  kind: WalletKind
}

/**
 * Privy lists wallets most-recently-connected first. Prefer the first external
 * wallet (in the order given), else the first embedded one, else `null`.
 * A wallet is embedded when its address is in `embeddedAddresses`.
 */
export function pickActiveSolanaWallet<W extends { address: string }>(
  wallets: readonly W[],
  embeddedAddresses: ReadonlySet<string>
): PickedWallet<W> | null {
  const external = wallets.find((w) => !embeddedAddresses.has(w.address))
  if (external) return { wallet: external, kind: "external" }
  const embedded = wallets.find((w) => embeddedAddresses.has(w.address))
  if (embedded) return { wallet: embedded, kind: "embedded" }
  return null
}
