"use client"

import { usePrivy } from "@privy-io/react-auth"
import {
  IconChevronDown,
  IconCopy,
  IconExternalLink,
  IconLogout,
  IconWallet,
} from "@tabler/icons-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { truncateWallet } from "@/lib/points/leaderboard"
import { useActiveSolanaWallet } from "@/lib/privy/wallet"

// The header wallet button (steering design.md "Top nav"): mono
// "Connect wallet" until Privy has a Solana wallet, then the truncated
// address (XXXX…XXXX) with a menu to copy it, open it on Solscan, or
// disconnect. The active wallet always comes from useActiveSolanaWallet,
// the one place the app decides which wallet it operates on.

const TRIGGER = "h-9 gap-2 px-3 font-mono"

export function WalletButton() {
  const { ready: privyReady, authenticated, login, logout } = usePrivy()
  const { active } = useActiveSolanaWallet()
  const [copied, setCopied] = useState(false)

  if (!authenticated) {
    return (
      <Button
        variant="outline"
        className={TRIGGER}
        disabled={!privyReady}
        aria-busy={!privyReady}
        onClick={() => login()}
      >
        Connect wallet
        <IconWallet aria-hidden />
      </Button>
    )
  }

  const address = active?.address ?? null

  async function copyAddress() {
    if (!address) return
    try {
      await navigator.clipboard.writeText(address)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // Clipboard unavailable (insecure context or denied): nothing to do.
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              className={TRIGGER}
              aria-label={
                address ? `Wallet ${address}` : "Wallet menu, no Solana wallet"
              }
            />
          }
        >
          <span className="tabular-nums">
            {address ? truncateWallet(address) : "No wallet"}
          </span>
          <IconChevronDown aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {address ? (
            <>
              <DropdownMenuItem onClick={copyAddress}>
                <IconCopy aria-hidden />
                Copy address
              </DropdownMenuItem>
              <DropdownMenuItem
                render={
                  <a
                    href={`https://solscan.io/account/${address}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                }
              >
                <IconExternalLink aria-hidden />
                View on Solscan
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          ) : null}
          <DropdownMenuItem onClick={() => void logout()}>
            <IconLogout aria-hidden />
            Disconnect
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <span aria-live="polite" className="sr-only">
        {copied ? "Address copied" : ""}
      </span>
    </>
  )
}
