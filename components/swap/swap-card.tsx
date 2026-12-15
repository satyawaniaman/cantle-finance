"use client"

import { usePrivy } from "@privy-io/react-auth"
import { IconArrowsUpDown, IconExternalLink } from "@tabler/icons-react"
import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useId, useMemo, useRef, useState } from "react"

import {
  AmountInput,
  parseAmountAtomic,
} from "@/components/action/amount-input"
import { TermsGate, needsTermsGate } from "@/components/compliance/terms-gate"
import { PageHeader } from "@/components/shell/page-header"
import { SlippagePopover } from "@/components/swap/slippage-popover"
import {
  SwapPreview,
  SwapPreviewSkeleton,
} from "@/components/swap/swap-preview"
import { RoutesPanel } from "@/components/swap/routes-panel"
import { TokenSelect } from "@/components/swap/token-select"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { balancesQueryKey, useBalances } from "@/hooks/use-balances"
import { useStockRoutes } from "@/hooks/use-stock-routes"
import {
  useSwapBuild,
  useSwapExecute,
  useSwapQuote,
  type SwapBuild,
} from "@/hooks/use-swap"
import { useTerms } from "@/hooks/use-terms"
import { capture } from "@/lib/analytics/client"
import type { BorrowRevenueProps } from "@/lib/analytics/events"
import { useSignAndSend, useSignOnly } from "@/lib/privy/sign"
import { useActiveSolanaWallet } from "@/lib/privy/wallet"
import { SOLSCAN_TX_BASE } from "@/lib/solana/constants"
import { rfqExpiryMs } from "@/lib/swap/rfq"
import {
  swapTokenByMint,
  visibleSwapTokens,
  WSOL_MINT,
  type SwapToken,
} from "@/lib/swap/tokens"
import { bytesToBase64 } from "@/lib/solana/tx-bytes"

// The swap card (design §13.3): Save's "In" / "Out" panels with a flip
// button, a labelled amount with balance and Max, a token picker, slippage,
// a quote refreshed every 15 s, and one primary button whose label names the
// blocker. Review builds on the server (fresh quote, platform fee, simulation)
// and the signature goes through the one Signing_Path.

/** Kept back for network fees and rent when the input is SOL. */
const SOL_FEE_RESERVE = 10_000_000n
const STALE_MS = 60_000

/** Wall clock for event handlers (never called during render). */
function now(): number {
  return Date.now()
}

function pick(
  tokens: readonly SwapToken[],
  mint: string | null,
  fallback: string
) {
  return (
    tokens.find((t) => t.mint === mint) ??
    tokens.find((t) => t.mint === fallback) ??
    tokens[0]
  )
}

export function SwapCard({
  xstockRestricted,
  initialInput,
  initialOutput,
}: {
  xstockRestricted: boolean
  initialInput: string | null
  initialOutput: string | null
}) {
  const tokens = useMemo(
    () => visibleSwapTokens(xstockRestricted),
    [xstockRestricted]
  )
  const [input, setInput] = useState(() =>
    pick(tokens, initialInput, "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v")
  )
  const [output, setOutput] = useState(() => {
    const out = pick(tokens, initialOutput, WSOL_MINT)
    return out.mint === input.mint
      ? (tokens.find((t) => t.mint !== input.mint) ?? out)
      : out
  })
  const [text, setText] = useState("")
  const [slippageBps, setSlippageBps] = useState(50)
  // A reviewed build and an error belong to the inputs they were made for;
  // any input change drops them.
  const inputsKey = `${input.mint}|${output.mint}|${text}|${slippageBps}`
  const [builtState, setBuiltState] = useState<{
    key: string
    build: SwapBuild
  } | null>(null)
  const [errorState, setErrorState] = useState<{
    key: string
    message: string
  } | null>(null)
  const built = builtState?.key === inputsKey ? builtState.build : null
  const error = errorState?.key === inputsKey ? errorState.message : null
  const setBuilt = (b: SwapBuild | null) =>
    setBuiltState(b ? { key: inputsKey, build: b } : null)
  const setError = (message: string | null) =>
    setErrorState(message ? { key: inputsKey, message } : null)
  const [pinnedVariantMint, setPinnedVariantMint] = useState<string | null>(
    null
  )
  const [signature, setSignature] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [termsOpen, setTermsOpen] = useState(false)
  const afterTerms = useRef<(() => void) | null>(null)
  const errorId = useId()

  const { login, ready: privyReady } = usePrivy()
  const { active } = useActiveSolanaWallet()
  const owner = active?.address ?? null
  const balances = useBalances(owner)
  const terms = useTerms()
  const build = useSwapBuild()
  const signAndSend = useSignAndSend()
  const signOnly = useSignOnly()
  const execute = useSwapExecute()
  const queryClient = useQueryClient()

  const amountAtomic = parseAmountAtomic(text, input.decimals)
  const params =
    amountAtomic !== null && amountAtomic > 0n
      ? {
          inputMint: input.mint,
          outputMint: output.mint,
          amountAtomic,
          slippageBps,
        }
      : null
  const quote = useSwapQuote(params)
  const outputTicker = output.stock?.ticker ?? null
  const compareParams =
    outputTicker && amountAtomic !== null && amountAtomic > 0n
      ? {
          ticker: outputTicker,
          mint: input.mint,
          amountAtomic,
          direction: "buy" as const,
          slippageBps,
        }
      : null
  const routeCompare = useStockRoutes(compareParams)
  useEffect(() => {
    const id = setTimeout(() => setPinnedVariantMint(null), 0)
    return () => clearTimeout(id)
  }, [input.mint, outputTicker])
  useEffect(() => {
    if (!routeCompare.data || pinnedVariantMint || !outputTicker) return
    const best = routeCompare.data.routes.find(
      (row) => row.best && row.status === "ok"
    )
    const token = best ? swapTokenByMint(best.mint) : undefined
    const id = setTimeout(() => {
      if (
        token &&
        token.mint !== output.mint &&
        token.stock?.ticker === outputTicker
      ) {
        setOutput(token)
      }
    }, 0)
    return () => clearTimeout(id)
  }, [routeCompare.data, pinnedVariantMint, output.mint, outputTicker])
  const touchesXStock = input.xstock || output.xstock

  const lamports = balances.data?.lamports ?? null
  const balanceOf = (t: SwapToken): bigint | null => {
    if (!balances.data) return null
    if (t.mint === WSOL_MINT) return balances.data.lamports
    return (
      balances.data.tokens.find((b) => b.mint === t.mint)?.amountAtomic ?? 0n
    )
  }
  const inBalance = balanceOf(input)
  const maxIn =
    inBalance === null
      ? null
      : input.mint === WSOL_MINT
        ? inBalance > SOL_FEE_RESERVE
          ? inBalance - SOL_FEE_RESERVE
          : 0n
        : inBalance

  const quoted = quote.data ?? null
  // A quote is on its way for the current inputs (the input stays live).
  const quoting = params !== null && !quoted && !quote.isError
  useEffect(() => {
    if (!quoted) return
    capture("swap_quoted", {
      input_mint: quoted.inputMint,
      output_mint: quoted.outputMint,
      platform_fee_bps: quoted.platformFee?.bps ?? 0,
      price_impact_pct: quoted.priceImpactPct,
    })
  }, [quoted])

  function revenue(): BorrowRevenueProps {
    return {
      protocol: "jupiter",
      ticker: output.symbol,
      market_id: "swap",
      action: "swap",
      usdc_amount: quoted?.swapUsdValue ?? 0,
      usdc_amount_atomic: (amountAtomic ?? 0n).toString(),
      referrer_account: null,
    }
  }

  let blocker: string | null = null
  if (!owner) blocker = null
  else if (amountAtomic === null || amountAtomic <= 0n)
    blocker = "Enter an amount"
  else if (maxIn !== null && amountAtomic > maxIn)
    blocker = `Insufficient ${input.symbol}`
  else if (lamports !== null && lamports < 5_000_000n)
    blocker = "Insufficient SOL for fees"
  else if (quote.isError)
    blocker = quote.error instanceof Error ? quote.error.message : "No route"
  else if (!quoted) blocker = "Fetching quote…"

  async function runBuild(): Promise<SwapBuild | null> {
    if (!owner || !params) return null
    setError(null)
    const rev = revenue()
    const startedAt = now()
    capture("tx_build_started", rev)
    try {
      const result = await build.mutateAsync({ ...params, owner })
      capture("tx_built", {
        ...rev,
        tx_count:
          result.execution.kind === "broadcast"
            ? result.execution.txs.length
            : 1,
        bytes: result.preview.txBytes.reduce((a, b) => a + b, 0),
        duration_ms: now() - startedAt,
      })
      setBuilt(result)
      return result
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "The venue returned an error."
      capture("tx_failed", {
        ...rev,
        stage: "build",
        failure_kind: "build_error",
        message,
      })
      setError(message)
      return null
    }
  }

  function withTerms(run: () => void) {
    if (needsTermsGate(terms, touchesXStock)) {
      afterTerms.current = run
      setTermsOpen(true)
      return
    }
    run()
  }

  async function sign() {
    if (!owner) return
    let current = built
    const expiry =
      current?.execution.kind === "managed"
        ? rfqExpiryMs(current.execution.order.expireAt)
        : null
    const expired = expiry !== null && expiry - now() < 2_000
    if (!current || now() - current.builtAt > STALE_MS || expired) {
      current = await runBuild()
      if (!current) return
    }
    setSending(true)
    setError(null)
    try {
      const rev = revenue()
      let sig: string | null = null
      if (current.execution.kind === "broadcast") {
        const [signature] = await signAndSend(
          current.execution.txs.map((t) => ({
            transaction: t.transaction,
            window: {
              blockhash: t.blockhash,
              lastValidBlockHeight: t.lastValidBlockHeight,
            },
          })),
          { revenue: rev }
        )
        sig = signature ?? null
      } else {
        const expiredCodes = new Set([-1, -1004, -1005, -2003])
        let lastMessage = "The swap could not be executed."
        let completed = false
        for (let attempt = 0; attempt < 2 && !completed; attempt++) {
          if (attempt > 0) {
            const rebuilt = await runBuild()
            if (!rebuilt || rebuilt.execution.kind !== "managed") break
            current = rebuilt
          }
          if (current.execution.kind !== "managed") break
          const managed = current.execution
          const startedAt = now()
          const signed = await signOnly(managed.order.transaction, {
            revenue: rev,
          })
          const result = await execute.mutateAsync({
            owner,
            inputMint: current.preview.inputMint,
            outputMint: current.preview.outputMint,
            signedTransaction: bytesToBase64(signed),
            requestId: managed.order.requestId,
            proof: managed.order.proof,
          })
          if (result.status === "Success" && result.signature) {
            sig = result.signature
            completed = true
            capture("tx_confirmed", {
              ...rev,
              tx_index: 0,
              signature: result.signature,
              duration_ms: now() - startedAt,
            })
            break
          }
          lastMessage = result.error ?? lastMessage
          if (!expiredCodes.has(result.code) || attempt === 1) break
        }
        if (!completed) {
          capture("tx_failed", {
            ...rev,
            stage: "confirm",
            failure_kind: "managed_execution_failed",
            message: lastMessage,
          })
          throw new Error(lastMessage)
        }
      }
      setSignature(sig)
      setBuilt(null)
      setText("")
      await queryClient.invalidateQueries({
        queryKey: balancesQueryKey(owner),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : "The swap failed.")
    } finally {
      setSending(false)
    }
  }

  function flip() {
    setInput(output)
    setOutput(input)
    setText("")
  }

  const busy = build.isPending || sending
  const primary = !owner
    ? {
        label: output.stock
          ? `Connect wallet to buy ${output.symbol}`
          : "Connect wallet",
        onClick: () => login(),
        disabled: !privyReady,
      }
    : blocker
      ? { label: blocker, onClick: () => {}, disabled: true }
      : built
        ? {
            label: sending ? "Confirm in wallet…" : `Swap ${output.symbol}`,
            onClick: () => void sign(),
            disabled: busy,
          }
        : {
            label: build.isPending ? "Reviewing…" : `Review ${output.symbol}`,
            onClick: () => withTerms(() => void runBuild()),
            disabled: busy,
          }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6">
      <PageHeader
        id="swap-title"
        title="Swap"
        subtitle="Swap tokens and buy xStocks, routed by Jupiter."
        actions={
          <SlippagePopover value={slippageBps} onChange={setSlippageBps} />
        }
        className="max-sm:flex-row max-sm:items-end max-sm:justify-between"
      />
      <section
        aria-labelledby="swap-title"
        className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4"
      >
        <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <AmountInput
                label="In"
                symbol={input.symbol}
                decimals={input.decimals}
                value={text}
                onChange={setText}
                balanceLabel="Balance"
                balanceAtomic={inBalance}
                maxAtomic={owner ? maxIn : null}
                invalid={blocker?.startsWith("Insufficient") ?? false}
                describedBy={error ? errorId : undefined}
                disabled={busy}
              />
            </div>
            <TokenSelect
              label="Pay with"
              value={input}
              tokens={tokens.filter((t) => t.mint !== output.mint)}
              onChange={setInput}
            />
          </div>
        </div>

        <div className="flex justify-center">
          <Button
            type="button"
            variant="secondary"
            size="icon"
            aria-label="Flip input and output"
            onClick={flip}
            disabled={busy}
          >
            <IconArrowsUpDown aria-hidden className="size-4" />
          </Button>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-lg border border-border p-3">
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium">Out</span>
            {quoting ? (
              <div aria-busy="true" className="flex h-6 items-center">
                <span className="sr-only">Fetching quote</span>
                <Skeleton className="h-4 w-24" />
              </div>
            ) : (
              <span
                className="font-mono tabular-nums text-base"
                aria-live="polite"
              >
                {quoted
                  ? (
                      Number(BigInt(quoted.outAmountAtomic)) /
                      10 ** output.decimals
                    ).toLocaleString("en-US", { maximumFractionDigits: 6 })
                  : "0.00"}
              </span>
            )}
          </div>
          <TokenSelect
            label="Receive"
            value={output}
            tokens={tokens.filter((t) => t.mint !== input.mint)}
            onChange={(token) => {
              setPinnedVariantMint(token.stock ? token.mint : null)
              setOutput(token)
            }}
          />
        </div>

        {output.stock && params ? (
          <RoutesPanel
            query={routeCompare}
            input={input}
            selectedMint={output.mint}
            connected={owner !== null}
            onConnect={() => login()}
            onSelect={(row) => {
              const token = swapTokenByMint(row.mint)
              if (!token) return
              setPinnedVariantMint(row.mint)
              setOutput(token)
            }}
          />
        ) : null}

        {quoted ? (
          <SwapPreview
            quote={built ? built.preview : quoted}
            lines={built ? built.preview.lines : null}
            input={input}
            output={output}
            refreshIn={quote.refreshIn}
          />
        ) : quoting ? (
          <SwapPreviewSkeleton />
        ) : null}

        <div aria-live="assertive" id={errorId} className="text-sm">
          {error ? <p className="text-destructive">{error}</p> : null}
        </div>

        <Button
          type="button"
          size="lg"
          className="w-full"
          onClick={primary.onClick}
          disabled={primary.disabled}
          aria-busy={busy || undefined}
        >
          {primary.label}
        </Button>

        {signature ? (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Swap confirmed.{" "}
            <a
              href={`${SOLSCAN_TX_BASE}${signature}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-primary underline"
            >
              View on Solscan
              <IconExternalLink aria-hidden className="size-3.5" />
            </a>
          </p>
        ) : null}

        <p className="text-xs text-muted-foreground">
          Cantle adds a{" "}
          {quoted?.platformFee
            ? `${(quoted.platformFee.bps / 100).toFixed(2)}%`
            : "small"}{" "}
          platform fee when its fee account exists, shown above before you sign.
        </p>

        <TermsGate
          open={termsOpen}
          onOpenChange={setTermsOpen}
          touchesXStock={touchesXStock}
          onAccepted={() => {
            const run = afterTerms.current
            afterTerms.current = null
            run?.()
          }}
        />
      </section>
    </div>
  )
}
