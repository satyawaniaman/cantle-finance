"use client"

// The single place the app decides which Solana wallet it operates on.
//
// The Solana subpath's ConnectedStandardSolanaWallet carries no
// walletClientType, so embedded wallets can't be picked out of
// `useWallets().wallets` directly. The linked account does carry it, so the
// embedded addresses come from `user.linkedAccounts` (as in Aeras
// lib/privy/solana.ts) and the pure resolver matches signers by address.

import { usePrivy, type WalletWithMetadata } from "@privy-io/react-auth"
import {
  useWallets,
  type ConnectedStandardSolanaWallet,
} from "@privy-io/react-auth/solana"
import { useEffect, useMemo } from "react"

import { capture, identifyWallet } from "@/lib/analytics/client"
import {
  pickActiveSolanaWallet,
  type WalletKind,
} from "@/lib/privy/wallet-pick"

export interface ActiveSolanaWallet {
  /** The signer object, for `useSignTransaction` and friends. */
  wallet: ConnectedStandardSolanaWallet
  /** Base58 address. Every balance, position, and fee payer check uses it. */
  address: string
  kind: WalletKind
}

export interface UseActiveSolanaWallet {
  active: ActiveSolanaWallet | null
  /** True once Privy and its Solana wallet list have both initialized. */
  ready: boolean
}

// Addresses already reported as `wallet_connected` in this page load. Module
// level so several components using the hook still emit once per address.
const reported = new Set<string>()

export function useActiveSolanaWallet(): UseActiveSolanaWallet {
  const { ready: privyReady, user } = usePrivy()
  const { ready: walletsReady, wallets } = useWallets()

  // Privy provisions embedded wallets with walletClientType "privy".
  const embeddedAddresses = useMemo(() => {
    const embedded = (user?.linkedAccounts ?? []).filter(
      (account): account is WalletWithMetadata =>
        account.type === "wallet" &&
        account.walletClientType === "privy" &&
        account.chainType === "solana"
    )
    return new Set(embedded.map((account) => account.address))
  }, [user])

  const active = useMemo<ActiveSolanaWallet | null>(() => {
    const picked = pickActiveSolanaWallet(wallets, embeddedAddresses)
    if (!picked) return null
    return {
      wallet: picked.wallet,
      address: picked.wallet.address,
      kind: picked.kind,
    }
  }, [wallets, embeddedAddresses])

  useEffect(() => {
    if (!active || reported.has(active.address)) return
    reported.add(active.address)
    identifyWallet(active.address, active.kind)
    capture("wallet_connected", {
      wallet_kind: active.kind,
      wallet_client: active.wallet.standardWallet.name,
    })
  }, [active])

  return { active, ready: privyReady && walletsReady }
}
