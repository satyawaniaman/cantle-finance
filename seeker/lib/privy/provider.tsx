"use client"

// Privy auth + Solana wallets. Ported from Aeras lib/privy/provider.tsx with:
// - external wallets first (Phantom, Solflare, Backpack, WalletConnect) and an
//   embedded Solana wallet only for users who log in without one;
// - Solana only: no EVM chains, no EVM embedded wallet;
// - removed: legal links, the access-token registrar, `showWalletUIs: false`
//   (Cantle keeps Privy's own confirmation UI for embedded-wallet signing).

import { PrivyProvider } from "@privy-io/react-auth"
import { toSolanaWalletConnectors } from "@privy-io/react-auth/solana"
import { createSolanaRpcSubscriptions } from "@solana/kit"
import { useMemo, type ReactNode } from "react"

import { clientEnv } from "@/lib/env/client"
import { getClientMeter } from "@/lib/solana/connection"
import { createMeteredRpcV5 } from "@/lib/solana/rpc"

function clientRoute(): string {
  return typeof location !== "undefined" && location.pathname
    ? location.pathname
    : "unknown"
}

export function PrivyAuthProvider({ children }: { children: ReactNode }) {
  const rpcUrl = clientEnv.NEXT_PUBLIC_SOLANA_RPC_URL

  // `toSolanaWalletConnectors` is exported from the `/solana` subpath in
  // 3.45.0, not the package root.
  const solanaConnectors = useMemo(() => toSolanaWalletConnectors(), [])

  const solanaRpcs = useMemo(
    () => ({
      "solana:mainnet": {
        // kit 5 RPC for Privy's standard-wallet hooks, metered on the client
        // meter like every other browser RPC call.
        rpc: createMeteredRpcV5(rpcUrl, getClientMeter(), clientRoute),
        rpcSubscriptions: createSolanaRpcSubscriptions(
          rpcUrl.replace(/^http/, "ws")
        ),
        blockExplorerUrl: "https://solscan.io",
      },
    }),
    [rpcUrl]
  )

  return (
    <PrivyProvider
      appId={clientEnv.NEXT_PUBLIC_PRIVY_APP_ID}
      config={{
        // Filters what the dashboard enables; Privy renders in dashboard order.
        loginMethods: ["wallet", "email", "google"],
        appearance: {
          walletChainType: "solana-only",
          walletList: [
            "detected_solana_wallets",
            "phantom",
            "solflare",
            "backpack",
            "wallet_connect",
          ],
          landingHeader: "Sign in to Cantle",
        },
        externalWallets: { solana: { connectors: solanaConnectors } },
        embeddedWallets: {
          // Email/social users get an embedded fallback; wallet users don't.
          solana: { createOnLogin: "users-without-wallets" },
          ethereum: { createOnLogin: "off" },
        },
        solana: { rpcs: solanaRpcs },
      }}
    >
      {children}
    </PrivyProvider>
  )
}
