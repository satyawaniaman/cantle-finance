"use client"

import { IconCopy } from "@tabler/icons-react"
import { useQueryClient } from "@tanstack/react-query"
import { useSyncExternalStore, useState } from "react"

import { Button } from "@/components/ui/button"
import { rewardsQueryKey } from "@/hooks/use-rewards"
import { analyticsHeaders } from "@/lib/analytics/client"
import {
  isReferralCode,
  referralMessage,
  REFERRAL_STORAGE_KEY,
} from "@/lib/points/referral"
import { useSignReferralMessage } from "@/lib/privy/sign"

// The referral card in the place of Save's "Claimable rewards" (design
// §3.7, §14.6): your link once you have a code, the referee count, and,
// when a referral code from a `?ref=` link is stored, a button to bind it
// with a wallet signature (no transaction, nothing is sent on chain).

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange)
  return () => window.removeEventListener("storage", onChange)
}
function readStoredCode(): string | null {
  try {
    const v = localStorage.getItem(REFERRAL_STORAGE_KEY)
    return isReferralCode(v) ? v : null
  } catch {
    return null
  }
}

export function ReferralCard({
  wallet,
  code,
  referees,
  referralPoints,
}: {
  wallet: string | null
  code: string | null
  referees: number
  referralPoints: string
}) {
  const stored = useSyncExternalStore(subscribe, readStoredCode, () => null)
  const signMessage = useSignReferralMessage()
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const link = code ? `https://cantlefinance.xyz/?ref=${code}` : null

  async function bind() {
    if (!wallet || !stored) return
    setBusy(true)
    setStatus(null)
    try {
      const issuedAt = new Date().toISOString()
      const signature = await signMessage(
        referralMessage(wallet, stored, issuedAt)
      )
      const res = await fetch("/api/rewards/referral", {
        method: "POST",
        headers: { "content-type": "application/json", ...analyticsHeaders() },
        body: JSON.stringify({ wallet, code: stored, issuedAt, signature }),
      })
      const body = (await res.json().catch(() => null)) as {
        message?: string
      } | null
      if (res.ok || res.status === 409 || res.status === 404) {
        localStorage.removeItem(REFERRAL_STORAGE_KEY)
        window.dispatchEvent(new StorageEvent("storage"))
      }
      setStatus(
        res.ok
          ? "Referral linked."
          : (body?.message ?? "Could not link the referral.")
      )
      await queryClient.invalidateQueries({ queryKey: rewardsQueryKey(wallet) })
    } catch (err) {
      setStatus(
        err instanceof Error ? err.message : "Could not link the referral."
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-medium">Referrals</h2>
        <p className="text-sm text-muted-foreground">
          <span className="font-mono tabular-nums">{referees}</span> referred ·{" "}
          <span className="font-mono tabular-nums">
            {BigInt(referralPoints).toLocaleString("en-US")}
          </span>{" "}
          points
        </p>
      </div>
      {link ? (
        <div className="flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-md bg-muted px-2 py-1.5 font-mono text-sm">
            {link}
          </code>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void navigator.clipboard.writeText(link)}
            aria-label="Copy referral link"
          >
            <IconCopy aria-hidden />
            Copy
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {wallet
            ? "Make your first transaction to get your referral link."
            : "Connect a wallet to see your referral link."}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        You earn 10% of the points your referees earn.
      </p>
      {stored && wallet && !code ? (
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <p className="text-sm">
            You were invited with code{" "}
            <span className="font-mono">{stored}</span>. Sign a message to link
            it (free, no transaction).
          </p>
          <Button
            onClick={() => void bind()}
            disabled={busy}
            aria-busy={busy || undefined}
            className="w-fit"
          >
            Link referral
          </Button>
        </div>
      ) : null}
      <p aria-live="polite" className="text-sm text-muted-foreground">
        {status}
      </p>
    </div>
  )
}
