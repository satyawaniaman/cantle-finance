"use client"

import { usePrivy } from "@privy-io/react-auth"
import { useQueryClient } from "@tanstack/react-query"
import { useId, useRef, useState } from "react"

import {
  AmountInput,
  parseAmountAtomic,
} from "@/components/action/amount-input"
import { TermsGate, needsTermsGate } from "@/components/compliance/terms-gate"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useBalances } from "@/hooks/use-balances"
import { stakingQueryKey, useStakeBuild, useStaking } from "@/hooks/use-staking"
import { useTerms } from "@/hooks/use-terms"
import { formatPercent, formatTokenAmount } from "@/lib/format"
import { claimAll } from "@/lib/points/claim-client"
import { useSignAndSend } from "@/lib/privy/sign"
import { useActiveSolanaWallet } from "@/lib/privy/wallet"

// $CANTLE staking on Streamflow (design §18): stake for a duration within
// the pool's bounds, unstake after unlock, claim rewards. Every tx is built
// on the server and signed through the one Signing_Path.

const DAY = 86_400

export function StakingCard() {
  const { active } = useActiveSolanaWallet()
  const owner = active?.address ?? null
  const { login } = usePrivy()
  const query = useStaking(owner, true)
  const balances = useBalances(owner)
  const build = useStakeBuild()
  const signAndSend = useSignAndSend()
  const terms = useTerms()
  const queryClient = useQueryClient()
  const [text, setText] = useState("")
  const [days, setDays] = useState("")
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [termsOpen, setTermsOpen] = useState(false)
  const afterTerms = useRef<(() => void) | null>(null)
  const daysId = useId()
  // Lock status is display only; the server refuses an early unstake.
  const [now] = useState(() => Date.now() / 1000)

  const data = query.data
  if (!data || !data.enabled) {
    return (
      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-medium">Staking</h2>
        <p className="pt-1 text-sm text-muted-foreground">
          {query.isError
            ? "Staking is unavailable right now."
            : "Staking opens after launch."}
        </p>
      </section>
    )
  }
  const pool = data.pool
  const minDays = Math.ceil(pool.minDurationSeconds / DAY)
  const maxDays = Math.floor(pool.maxDurationSeconds / DAY)
  const balance =
    balances.data?.tokens.find((t) => t.mint === pool.mint)?.amountAtomic ??
    null
  const amount = parseAmountAtomic(text, pool.decimals)
  const nDays = Number(days)
  const daysOk = Number.isInteger(nDays) && nDays >= minDays && nDays <= maxDays

  async function run(input: Parameters<typeof build.mutateAsync>[0]) {
    if (!owner) return
    setBusy(true)
    setStatus(null)
    try {
      const { txs } = await build.mutateAsync(input)
      const sigs = await signAndSend(
        txs.map((t) => ({
          transaction: t.transaction,
          window: {
            blockhash: t.blockhash,
            lastValidBlockHeight: t.lastValidBlockHeight,
          },
        }))
      )
      claimAll(owner, sigs)
      setStatus("Confirmed.")
      setText("")
      await queryClient.invalidateQueries({ queryKey: stakingQueryKey(owner) })
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "The transaction failed.")
    } finally {
      setBusy(false)
    }
  }

  function withTerms(fn: () => void) {
    if (needsTermsGate(terms, false)) {
      afterTerms.current = fn
      setTermsOpen(true)
    } else fn()
  }

  const entries = data.position?.entries ?? []

  return (
    <section
      aria-labelledby="staking-title"
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="staking-title" className="font-medium">
          Stake $CANTLE
        </h2>
        <p className="text-sm text-muted-foreground">
          Total staked{" "}
          <span className="font-mono tabular-nums">
            {formatTokenAmount(
              Number(BigInt(pool.totalStakedAtomic)) / 10 ** pool.decimals
            )}
          </span>
        </p>
      </div>
      <p className="text-sm text-muted-foreground">
        Stakers share the staking reward pool that weekly buybacks fund. Longer
        locks earn a larger share. Lock: {minDays}–{maxDays} days.
        {pool.streamflowFeeFraction !== null
          ? ` Streamflow keeps ${formatPercent(pool.streamflowFeeFraction)} of claimed rewards.`
          : ""}
      </p>
      <AmountInput
        label="Amount"
        symbol="CANTLE"
        decimals={pool.decimals}
        value={text}
        onChange={setText}
        balanceLabel="Wallet balance"
        balanceAtomic={balance}
        maxAtomic={owner ? balance : null}
        disabled={busy}
      />
      <div className="flex flex-col gap-2">
        <Label htmlFor={daysId}>Lock (days)</Label>
        <Input
          id={daysId}
          inputMode="numeric"
          value={days}
          onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))}
          placeholder={`${minDays}–${maxDays}`}
          aria-invalid={days !== "" && !daysOk ? true : undefined}
          className="h-10 font-mono"
          disabled={busy}
        />
      </div>
      {!owner ? (
        <Button onClick={() => login()}>Connect wallet</Button>
      ) : (
        <Button
          disabled={
            busy ||
            !amount ||
            amount <= 0n ||
            !daysOk ||
            (balance !== null && amount > balance)
          }
          aria-busy={busy || undefined}
          onClick={() =>
            withTerms(
              () =>
                void run({
                  owner,
                  action: "stake",
                  amountAtomic: amount ?? 0n,
                  durationSeconds: nDays * DAY,
                })
            )
          }
        >
          {balance !== null && amount !== null && amount > balance
            ? "Insufficient CANTLE"
            : "Stake"}
        </Button>
      )}
      {entries.length > 0 ? (
        <ul className="flex flex-col divide-y divide-border text-sm">
          {entries.map((e) => (
            <li
              key={e.nonce}
              className="flex items-center justify-between gap-2 py-2"
            >
              <span className="font-mono tabular-nums">
                {formatTokenAmount(
                  Number(BigInt(e.amountAtomic)) / 10 ** pool.decimals
                )}{" "}
                CANTLE
              </span>
              <span className="text-muted-foreground">
                {now < e.unlockAt
                  ? `Locked until ${new Date(e.unlockAt * 1000).toISOString().slice(0, 10)}`
                  : "Unlocked"}
              </span>
              <span className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy || pool.rewardPools.length === 0}
                  onClick={() =>
                    withTerms(
                      () =>
                        void run({
                          owner: owner!,
                          action: "claim",
                          nonce: e.nonce,
                        })
                    )
                  }
                >
                  Claim
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy || now < e.unlockAt}
                  onClick={() =>
                    withTerms(
                      () =>
                        void run({
                          owner: owner!,
                          action: "unstake",
                          nonce: e.nonce,
                        })
                    )
                  }
                >
                  Unstake
                </Button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <p aria-live="polite" className="text-sm text-muted-foreground">
        {status}
      </p>
      <TermsGate
        open={termsOpen}
        onOpenChange={setTermsOpen}
        touchesXStock={false}
        onAccepted={() => {
          const fn = afterTerms.current
          afterTerms.current = null
          fn?.()
        }}
      />
    </section>
  )
}
