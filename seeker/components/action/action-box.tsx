"use client"

import { usePrivy } from "@privy-io/react-auth"
import { IconExternalLink } from "@tabler/icons-react"
import { useQueryClient } from "@tanstack/react-query"
import { useId, useMemo, useRef, useState } from "react"

import {
  AmountInput,
  parseAmountAtomic,
} from "@/components/action/amount-input"
import {
  PreviewLines,
  type LivePreview,
} from "@/components/action/preview-lines"
import { StepRunner } from "@/components/action/step-runner"
import { TermsGate, needsTermsGate } from "@/components/compliance/terms-gate"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { balancesQueryKey } from "@/hooks/use-balances"
import {
  LendBuildError,
  useLendBuild,
  type LendBuild,
} from "@/hooks/use-lend-build"
import { marketsQueryKey } from "@/hooks/use-markets"
import { poolsQueryKey } from "@/hooks/use-pools"
import { positionsQueryKey } from "@/hooks/use-positions"
import { useTerms } from "@/hooks/use-terms"
import { capture } from "@/lib/analytics/client"
import type { BorrowRevenueProps, TxAction } from "@/lib/analytics/events"
import { toLimitLegs } from "@/lib/borrow/health"
import {
  PRICE_SCALE,
  SOL_RESERVE_LAMPORTS,
  atomicToNumber,
  availableToBorrowAtomic,
  maxWithdrawAtomic,
} from "@/lib/borrow/limit"
import { netReceivedAtomic, originationFeeLine } from "@/lib/fees/origination"
import { positionNftStorageKey } from "@/lib/jupiter/borrow"
import { claimAll } from "@/lib/points/claim-client"
import {
  legsAfter,
  liquidationAfter,
  oursHealth,
  type LegChange,
} from "@/lib/markets/preview"
import type {
  ActionLeg,
  AssetMarket,
  BuildRequest,
  LendAction,
  PositionLeg,
  TokenRef,
  VenuePosition,
} from "@/lib/markets/types"
import { useSignAndSend } from "@/lib/privy/sign"
import { SolanaSendError } from "@/lib/solana/send-confirm"
import { cn } from "@/lib/utils"

// The Project 0-style action box (design §3.7, AC-5d.1–AC-5d.12): tabs
// Deposit / Borrow / Withdraw / Repay, an optional collateral leg on Borrow
// (deposit+borrow) and on Repay (repay+withdraw), a live preview, then the
// server's reviewed preview, then signing through the one Signing_Path.
//
// State machine: editing → reviewing (POST build) → ready (server preview)
// → signing → confirmed | failed. Editing an amount in `ready` discards the
// build; a `ready` build older than 60 s is rebuilt on click. A 422
// `tx_too_large` with stepMode true runs the pair as two single-leg steps;
// stepMode false shows the venue link and no retry. The wallet prompt only
// opens from `ready`, which a failed build or simulation never reaches.

const WSOL_MINT = "So11111111111111111111111111111111111111112"
const STALE_MS = 60_000
const PRICE_ONE = 10n ** BigInt(PRICE_SCALE)

type Phase =
  | { kind: "editing" }
  | { kind: "reviewing" }
  | { kind: "ready"; build: LendBuild }
  | { kind: "signing"; build: LendBuild }
  | { kind: "confirmed"; signatures: string[] }
  | { kind: "failed"; message: string }
  | { kind: "venue"; url: string }

interface StepMode {
  requests: BuildRequest[]
  labels: string[]
  index: number
}

const TAB_LABELS: Record<LendAction, string> = {
  deposit: "Deposit",
  borrow: "Borrow",
  withdraw: "Withdraw",
  repay: "Repay",
}

function depositTemplate(m: AssetMarket): PositionLeg {
  return {
    assetId: m.id,
    registered: true,
    token: m.token,
    amountAtomic: 0n,
    priceScaled: m.priceScaled,
    liquidationPriceScaled: m.liquidationPriceScaled,
    priceValid: m.priceValid,
    weightBps: m.liquidationThresholdBps,
    maxLtvBps: m.maxLtvBps,
  }
}

function debtTemplate(m: AssetMarket): PositionLeg {
  const price = m.debtPriceScaled ?? 0n
  return {
    assetId: m.id,
    registered: true,
    token: m.debtToken ?? m.token,
    amountAtomic: 0n,
    priceScaled: price,
    liquidationPriceScaled: price,
    priceValid: m.priceValid,
    weightBps: m.borrowFactorBps,
    maxLtvBps: 0n,
  }
}

function legAmount(legs: readonly PositionLeg[], assetId: string): bigint {
  return legs.find((l) => l.assetId === assetId)?.amountAtomic ?? 0n
}

function minBig(a: bigint, b: bigint): bigint {
  return a < b ? a : b
}

function txAction(req: BuildRequest): TxAction {
  if (!req.secondary) return req.primary.action
  return req.primary.action === "deposit"
    ? "deposit_and_borrow"
    : "repay_and_withdraw"
}

/** Plain-language text for a send failure (design §24 client side). */
function sendFailureMessage(err: unknown): string {
  if (err instanceof SolanaSendError) {
    if (err.kind === "expired") {
      return "The transaction expired before it landed. Review again to rebuild it."
    }
    if (err.kind === "unknown") {
      return err.signature
        ? `The network did not answer in time. Check the transaction on Solscan: ${err.signature}`
        : "The network did not answer in time. Check your wallet history before retrying."
    }
    if (err.kind === "failed") return "The transaction failed on chain."
    return "The network rejected the transaction."
  }
  const msg = err instanceof Error ? err.message : String(err)
  if (/reject|denied|declin|cancel|closed|abort/i.test(msg)) {
    return "You declined the signature request."
  }
  return "Signing failed. Try again."
}

export function ActionBox({
  market,
  rows,
  position,
  owner,
  walletBalanceOf,
  initialAction,
}: {
  market: AssetMarket
  /** Every row of the same market (collateral choices for Kamino pairs). */
  rows: readonly AssetMarket[]
  /** The owner's position on this market / vault / Earn token, if any. */
  position: VenuePosition | null
  owner: string | null
  /** Wallet balance in atomic units (lamports for SOL), null while loading. */
  walletBalanceOf: (mint: string) => bigint | null
  initialAction: LendAction
}) {
  const { login, ready: privyReady } = usePrivy()
  const queryClient = useQueryClient()
  const terms = useTerms()
  const build = useLendBuild()
  const signAndSend = useSignAndSend()
  const errorId = useId()
  const collateralId = useId()

  const isEarn = market.kind === "jupiter-earn"
  const isVault = market.kind === "jupiter-vault"
  const tabs: LendAction[] = isEarn
    ? ["deposit", "withdraw"]
    : ["deposit", "borrow", "withdraw", "repay"]
  const [tab, setTab] = useState<LendAction>(
    tabs.includes(initialAction) ? initialAction : "deposit"
  )
  const [amountText, setAmountText] = useState("")
  const [fullAmount, setFullAmount] = useState(false)
  const [sideText, setSideText] = useState("")
  const [sideFull, setSideFull] = useState(false)
  const [sideAssetId, setSideAssetId] = useState<string>("")
  const [phase, setPhase] = useState<Phase>({ kind: "editing" })
  const [step, setStep] = useState<StepMode | null>(null)
  const [signatures, setSignatures] = useState<string[]>([])
  const [termsOpen, setTermsOpen] = useState(false)
  const afterTerms = useRef<(() => void) | null>(null)

  const touchesXStock = market.marketId === "kamino-xstocks" || market.isXStock
  const deposits = useMemo(() => position?.deposits ?? [], [position])
  const borrows = useMemo(() => position?.borrows ?? [], [position])

  // The token each side of the current tab moves.
  const primaryToken: TokenRef =
    tab === "deposit" || tab === "withdraw"
      ? market.token
      : (market.debtToken ?? market.token)
  const primaryAtomic = parseAmountAtomic(amountText, primaryToken.decimals)

  // The optional second leg: collateral to add (Borrow) or to withdraw (Repay).
  const sideAction: LendAction | null = isEarn
    ? null
    : tab === "borrow"
      ? "deposit"
      : tab === "repay"
        ? "withdraw"
        : null
  const sideChoices: AssetMarket[] = useMemo(() => {
    if (sideAction === null) return []
    if (isVault) return [market]
    if (sideAction === "deposit") {
      return rows.filter((r) => r.canDeposit && r.maxLtvBps > 0n)
    }
    return rows.filter((r) => deposits.some((d) => d.assetId === r.id))
  }, [sideAction, isVault, market, rows, deposits])
  const sideMarket =
    sideChoices.find((r) => r.id === sideAssetId) ??
    (isVault ? market : undefined)
  const sideAtomic =
    sideMarket && sideText
      ? parseAmountAtomic(sideText, sideMarket.token.decimals)
      : null

  function resetBuild() {
    build.reset()
    setStep(null)
    if (phase.kind !== "confirmed") setPhase({ kind: "editing" })
  }

  function edit<T>(setter: (v: T) => void) {
    return (v: T) => {
      setter(v)
      if (phase.kind !== "editing" && phase.kind !== "signing") {
        resetBuild()
        setPhase({ kind: "editing" })
      }
    }
  }

  // ---- Limits (advisory; the server re-checks on fresh reads) ----------

  const sideChange: LegChange | null = useMemo(
    () =>
      sideAction && sideMarket && sideAtomic !== null && sideAtomic > 0n
        ? {
            action: sideAction,
            template: depositTemplate(sideMarket),
            amountAtomic: sideAtomic,
            max: sideFull,
          }
        : null,
    [sideAction, sideMarket, sideAtomic, sideFull]
  )

  const walletPrimary = (() => {
    const raw = walletBalanceOf(primaryToken.mint)
    if (raw === null) return null
    if (primaryToken.mint === WSOL_MINT && tab === "deposit") {
      return raw > SOL_RESERVE_LAMPORTS ? raw - SOL_RESERVE_LAMPORTS : 0n
    }
    return raw
  })()

  const maxAtomic: bigint | null = (() => {
    switch (tab) {
      case "deposit": {
        if (walletPrimary === null) return null
        const cap = market.depositCapRemainingAtomic
        return cap === null ? walletPrimary : minBig(walletPrimary, cap)
      }
      case "withdraw": {
        const index = deposits.findIndex((d) => d.assetId === market.id)
        if (index < 0) return 0n
        const deposited = deposits[index].amountAtomic
        const limit = toLimitLegs({
          deposits: [...deposits],
          borrows: [...borrows],
        })
        const max =
          borrows.length === 0
            ? deposited
            : maxWithdrawAtomic(index, limit.deposits, limit.borrows)
        return isEarn ? minBig(max, market.availableLiquidityAtomic) : max
      }
      case "borrow": {
        const base = sideChange
          ? legsAfter(deposits, borrows, [sideChange])
          : { deposits: [...deposits], borrows: [...borrows] }
        const limit = toLimitLegs(base)
        return availableToBorrowAtomic({
          pools: limit.deposits.map((d) => ({
            atomic: d.amountAtomic,
            decimals: d.decimals,
            priceScaled: d.priceScaled,
            ltvBps: d.weightBps,
          })),
          borrowDecimals: primaryToken.decimals,
          debtAtomic: 0n,
          borrowFactorBps: market.borrowFactorBps,
          debtPriceScaled: market.debtPriceScaled ?? PRICE_ONE,
          debtLegs: limit.borrows,
          borrowCapRemainingAtomic: market.borrowCapRemainingAtomic,
          liquidityAtomic: market.availableLiquidityAtomic,
          ...(market.minimumBorrowAtomic !== null
            ? { minimumBorrowAtomic: market.minimumBorrowAtomic }
            : {}),
        })
      }
      case "repay": {
        const debt = legAmount(borrows, market.id)
        const bal = walletBalanceOf(primaryToken.mint)
        return bal === null ? debt : minBig(debt, bal)
      }
    }
  })()

  const balanceForTab: { label: string; atomic: bigint | null } =
    tab === "withdraw"
      ? { label: "Deposited", atomic: legAmount(deposits, market.id) }
      : tab === "repay"
        ? { label: "Debt", atomic: legAmount(borrows, market.id) }
        : {
            label: "Wallet balance",
            atomic: walletBalanceOf(primaryToken.mint),
          }

  const sideMax: bigint | null = (() => {
    if (!sideMarket || !sideAction) return null
    if (sideAction === "deposit") {
      const raw = walletBalanceOf(sideMarket.token.mint)
      if (raw === null) return null
      return sideMarket.token.mint === WSOL_MINT
        ? raw > SOL_RESERVE_LAMPORTS
          ? raw - SOL_RESERVE_LAMPORTS
          : 0n
        : raw
    }
    return legAmount(deposits, sideMarket.id)
  })()

  const blocker: string | null = (() => {
    if (!owner) return null
    if (tab === "deposit" && !market.canDeposit) return "Deposits are paused"
    if (tab === "borrow" && !market.canBorrow)
      return "Borrowing is not available"
    if (primaryAtomic === null || (primaryAtomic === 0n && !fullAmount)) {
      return "Enter an amount"
    }
    if (maxAtomic !== null && primaryAtomic > maxAtomic) {
      if (tab === "deposit") return "Exceeds your wallet balance"
      if (tab === "borrow") return "Exceeds your borrow limit"
      if (tab === "withdraw") return "Exceeds what you can withdraw"
      return "Exceeds your debt or wallet balance"
    }
    if (
      tab === "borrow" &&
      market.minimumBorrowAtomic !== null &&
      primaryAtomic < market.minimumBorrowAtomic
    ) {
      return "Below the minimum borrow"
    }
    if (sideText && sideAtomic === null)
      return "Enter a valid collateral amount"
    if (sideAtomic !== null && sideMax !== null && sideAtomic > sideMax) {
      return sideAction === "deposit"
        ? "Collateral exceeds your wallet balance"
        : "Collateral exceeds your deposit"
    }
    return null
  })()

  // ---- The request ------------------------------------------------------

  function request(): BuildRequest | null {
    if (!owner || primaryAtomic === null) return null
    const main: ActionLeg = {
      action: tab,
      assetId: market.id,
      amountAtomic: primaryAtomic,
      max: (tab === "withdraw" || tab === "repay") && fullAmount,
    }
    if (sideChange && sideMarket && sideAction) {
      const side: ActionLeg = {
        action: sideAction,
        assetId: sideMarket.id,
        amountAtomic: sideChange.amountAtomic,
        max: sideAction === "withdraw" && sideFull,
      }
      // Pairs are deposit → borrow and repay → withdraw (§7.3).
      return tab === "borrow"
        ? { owner, marketId: market.marketId, primary: side, secondary: main }
        : { owner, marketId: market.marketId, primary: main, secondary: side }
    }
    return { owner, marketId: market.marketId, primary: main }
  }

  function revenueFor(req: BuildRequest): BorrowRevenueProps {
    const leg = req.primary
    const m = rows.find((r) => r.id === leg.assetId) ?? market
    const debtSide = leg.action === "borrow" || leg.action === "repay"
    const token = debtSide ? (m.debtToken ?? m.token) : m.token
    const price = debtSide ? (m.debtPriceScaled ?? 0n) : m.priceScaled
    return {
      protocol: market.venue,
      ticker: token.symbol,
      market_id: market.marketId,
      action: txAction(req),
      usdc_amount:
        atomicToNumber(leg.amountAtomic, token.decimals) *
        atomicToNumber(price, PRICE_SCALE),
      usdc_amount_atomic: leg.amountAtomic.toString(),
      referrer_account: null,
    }
  }

  // ---- Live preview -----------------------------------------------------

  const live: LivePreview = useMemo(() => {
    const changes: LegChange[] = []
    if (sideChange && tab === "borrow") changes.push(sideChange)
    if (primaryAtomic !== null && primaryAtomic > 0n) {
      changes.push({
        action: tab,
        template:
          tab === "deposit" || tab === "withdraw"
            ? depositTemplate(market)
            : debtTemplate(market),
        amountAtomic: primaryAtomic,
        max: fullAmount,
      })
    }
    if (sideChange && tab === "repay") changes.push(sideChange)
    const after = legsAfter(deposits, borrows, changes)
    const anyInvalid = [
      ...deposits,
      ...borrows,
      ...after.deposits,
      ...after.borrows,
    ].some((l) => !l.priceValid)
    const collateralId =
      tab === "deposit" || tab === "withdraw"
        ? market.id
        : (sideChange?.template.assetId ?? null)
    const liq = liquidationAfter(after, collateralId)
    const feeLine =
      tab === "borrow" && primaryAtomic !== null && market.debtToken
        ? originationFeeLine({
            borrowAtomic: primaryAtomic,
            bps: market.cantleBorrowFeeBps,
            mint: market.debtToken.mint,
            decimals: market.debtToken.decimals,
            symbol: market.debtToken.symbol,
          })
        : null
    return {
      lines: feeLine ? [feeLine] : [],
      healthBeforeBps: position?.healthFactorBps ?? null,
      healthAfterBps: anyInvalid ? "unknown" : oursHealth(after),
      liquidationPriceScaled: anyInvalid ? null : liq.priceScaled,
      netReceived:
        tab === "borrow" && primaryAtomic !== null && market.debtToken
          ? {
              atomic: netReceivedAtomic(
                primaryAtomic,
                feeLine?.amountAtomic ?? 0n
              ),
              decimals: market.debtToken.decimals,
              symbol: market.debtToken.symbol,
            }
          : null,
    }
  }, [
    tab,
    primaryAtomic,
    fullAmount,
    sideChange,
    market,
    deposits,
    borrows,
    position,
  ])

  const symbolFor = (mint: string | null): string => {
    if (mint === null) return "SOL"
    const all = rows.flatMap((r) => [
      r.token,
      ...(r.debtToken ? [r.debtToken] : []),
    ])
    return all.find((t) => t.mint === mint)?.symbol ?? ""
  }

  // ---- Flow -------------------------------------------------------------

  function withTerms(run: () => void) {
    if (needsTermsGate(terms, touchesXStock)) {
      afterTerms.current = run
      setTermsOpen(true)
      return
    }
    run()
  }

  async function review(req: BuildRequest, mode: StepMode | null) {
    setPhase({ kind: "reviewing" })
    const revenue = revenueFor(req)
    const startedAt = Date.now()
    capture("tx_build_started", revenue)
    try {
      const result = await build.mutateAsync(req)
      capture("tx_built", {
        ...revenue,
        tx_count: result.txs.length,
        bytes: result.preview.txBytes.reduce((a, b) => a + b, 0),
        duration_ms: Date.now() - startedAt,
      })
      setPhase({ kind: "ready", build: result })
    } catch (err) {
      const e =
        err instanceof LendBuildError
          ? err
          : new LendBuildError({
              code: "venue_error",
              status: 0,
              message: "The venue returned an error. Try again.",
            })
      capture("tx_failed", {
        ...revenue,
        stage: "build",
        failure_kind: e.code,
        message: e.message,
      })
      if (e.code === "terms_required") {
        afterTerms.current = () => void review(req, mode)
        setTermsOpen(true)
        setPhase({ kind: "editing" })
        return
      }
      if (e.code === "tx_too_large" && e.stepMode && req.secondary && !mode) {
        const steps: StepMode = {
          requests: [
            { owner: req.owner, marketId: req.marketId, primary: req.primary },
            {
              owner: req.owner,
              marketId: req.marketId,
              primary: req.secondary,
            },
          ],
          labels: [
            TAB_LABELS[req.primary.action],
            TAB_LABELS[req.secondary.action],
          ],
          index: 0,
        }
        setStep(steps)
        await review(steps.requests[0], steps)
        return
      }
      if (e.code === "tx_too_large") {
        setPhase({
          kind: "venue",
          url:
            e.venueUrl ??
            (market.venue === "kamino"
              ? "https://app.kamino.finance/"
              : "https://jup.ag/lend"),
        })
        return
      }
      setPhase({ kind: "failed", message: e.message })
    }
  }

  function currentRequest(): BuildRequest | null {
    return step ? step.requests[step.index] : request()
  }

  function onReview() {
    const req = currentRequest()
    if (!req) return
    withTerms(() => void review(req, step))
  }

  async function onSign(ready: LendBuild) {
    const req = currentRequest()
    if (!req || !owner) return
    if (Date.now() - ready.builtAt > STALE_MS) {
      await review(req, step)
      return
    }
    // A new Jupiter position's NFT id is stored before signing so the next
    // read finds it even if the page closes mid-flow.
    if (ready.jupiterNftId !== null && ready.jupiterNftId > 0 && isVault) {
      try {
        localStorage.setItem(
          positionNftStorageKey(owner, Number(market.ref)),
          String(ready.jupiterNftId)
        )
      } catch {
        // Storage disabled: discovery finds the position on the next read.
      }
    }
    setPhase({ kind: "signing", build: ready })
    try {
      const sigs = await signAndSend(
        ready.txs.map((tx) => ({
          transaction: tx.transaction,
          window: {
            blockhash: tx.blockhash,
            lastValidBlockHeight: tx.lastValidBlockHeight,
          },
        })),
        { revenue: revenueFor(req) }
      )
      const all = [...signatures, ...sigs]
      setSignatures(all)
      // Points are credited server-side from chain (design §14.1).
      claimAll(owner, sigs)
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: marketsQueryKey(market.marketId),
        }),
        queryClient.invalidateQueries({ queryKey: positionsQueryKey(owner) }),
        queryClient.invalidateQueries({ queryKey: balancesQueryKey(owner) }),
        queryClient.invalidateQueries({ queryKey: poolsQueryKey(owner) }),
      ])
      if (step && step.index === 0) {
        const next = { ...step, index: 1 }
        setStep(next)
        await review(next.requests[1], next)
        return
      }
      setPhase({ kind: "confirmed", signatures: all })
    } catch (err) {
      setPhase({ kind: "failed", message: sendFailureMessage(err) })
    }
  }

  function startOver() {
    build.reset()
    setStep(null)
    setSignatures([])
    setAmountText("")
    setSideText("")
    setFullAmount(false)
    setSideFull(false)
    setPhase({ kind: "editing" })
  }

  // ---- Render -----------------------------------------------------------

  const pending = phase.kind === "reviewing" || phase.kind === "signing"
  const inputsLocked = pending || phase.kind === "confirmed" || step !== null
  const serverPreview =
    phase.kind === "ready" || phase.kind === "signing"
      ? phase.build.preview
      : null
  const errorText = phase.kind === "failed" ? phase.message : null
  const stepLabel = step
    ? ` ${step.index + 1} of ${step.requests.length}`
    : (phase.kind === "ready" || phase.kind === "signing") &&
        phase.build.txs.length > 1
      ? ` 1 of ${phase.build.txs.length}`
      : ""

  let primary: { label: string; onClick?: () => void; disabled: boolean }
  if (!owner) {
    primary = {
      label: "Connect wallet",
      onClick: () => login(),
      disabled: !privyReady,
    }
  } else if (phase.kind === "reviewing") {
    primary = { label: "Reviewing…", disabled: true }
  } else if (phase.kind === "signing") {
    primary = { label: "Waiting for signature…", disabled: true }
  } else if (phase.kind === "ready") {
    const b = phase.build
    primary = {
      label: `Sign${stepLabel}`,
      onClick: () => void onSign(b),
      disabled: !b.preview.simulation.ok,
    }
  } else if (phase.kind === "confirmed") {
    primary = { label: "Done", onClick: startOver, disabled: false }
  } else if (phase.kind === "venue") {
    primary = { label: "Manage on the venue", disabled: true }
  } else if (blocker && !step) {
    primary = { label: blocker, disabled: true }
  } else {
    primary = {
      label: step ? `Review step${stepLabel}` : "Review",
      onClick: onReview,
      disabled: false,
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Tabs
        value={tab}
        onValueChange={(v) => {
          if (inputsLocked) return
          setTab(v as LendAction)
          setAmountText("")
          setFullAmount(false)
          setSideText("")
          setSideFull(false)
          setSideAssetId("")
          resetBuild()
        }}
      >
        <TabsList className="w-full">
          {tabs.map((t) => (
            <TabsTrigger key={t} value={t} disabled={inputsLocked && t !== tab}>
              {TAB_LABELS[t]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <AmountInput
        label={`${TAB_LABELS[tab]} amount`}
        symbol={primaryToken.symbol}
        decimals={primaryToken.decimals}
        value={amountText}
        onChange={edit((text: string) => {
          setAmountText(text)
          setFullAmount(false)
        })}
        balanceLabel={balanceForTab.label}
        balanceAtomic={balanceForTab.atomic}
        maxAtomic={owner ? maxAtomic : null}
        onMax={(max) => {
          // Full withdraw / full repay use the venue's "max" sentinel.
          if (tab === "withdraw")
            setFullAmount(max === legAmount(deposits, market.id))
          if (tab === "repay")
            setFullAmount(max === legAmount(borrows, market.id))
        }}
        invalid={
          !!blocker && blocker !== "Enter an amount" && amountText !== ""
        }
        describedBy={errorId}
        disabled={inputsLocked}
      />

      {sideAction && sideChoices.length > 0 ? (
        <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
          {!isVault ? (
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={collateralId} className="font-normal">
                {sideAction === "deposit"
                  ? "Add collateral (optional)"
                  : "Withdraw collateral (optional)"}
              </Label>
              <select
                id={collateralId}
                value={sideAssetId}
                disabled={inputsLocked}
                onChange={(e) => edit(setSideAssetId)(e.target.value)}
                className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">None</option>
                {sideChoices.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.token.symbol}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          {sideMarket ? (
            <AmountInput
              label={
                sideAction === "deposit"
                  ? `Add ${sideMarket.token.symbol} collateral (optional)`
                  : `Withdraw ${sideMarket.token.symbol} collateral (optional)`
              }
              symbol={sideMarket.token.symbol}
              decimals={sideMarket.token.decimals}
              value={sideText}
              onChange={edit((text: string) => {
                setSideText(text)
                setSideFull(false)
              })}
              balanceLabel={
                sideAction === "deposit" ? "Wallet balance" : "Deposited"
              }
              balanceAtomic={sideMax}
              maxAtomic={owner && sideAction === "deposit" ? sideMax : null}
              disabled={inputsLocked}
            />
          ) : null}
        </div>
      ) : null}

      {step ? (
        <StepRunner
          steps={step.labels.map((label, i) => ({
            label,
            done:
              i < step.index ||
              (i === step.index && phase.kind === "confirmed"),
          }))}
          current={step.index}
        />
      ) : null}

      <PreviewLines
        live={live}
        server={serverPreview}
        netReceived={
          market.debtToken
            ? {
                decimals: market.debtToken.decimals,
                symbol: market.debtToken.symbol,
              }
            : null
        }
        symbolFor={symbolFor}
        showHealth={!isEarn}
      />

      <div id={errorId} aria-live="polite" className="text-sm">
        {errorText ? (
          <p role="alert" className="text-destructive">
            {errorText}
          </p>
        ) : null}
        {phase.kind === "venue" ? (
          <p>
            This position is too large to manage in one transaction here.{" "}
            <a
              href={phase.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-primary underline"
            >
              Manage it on{" "}
              {market.venue === "kamino" ? "Kamino" : "Jupiter Lend"}
              <IconExternalLink aria-hidden className="size-3" />
            </a>
          </p>
        ) : null}
        {phase.kind === "confirmed" ? (
          <div className="flex flex-col gap-1">
            <p>Transaction confirmed.</p>
            {phase.signatures.map((sig) => (
              <a
                key={sig}
                href={`https://solscan.io/tx/${sig}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-xs text-primary underline"
              >
                {sig.slice(0, 8)}…{sig.slice(-8)} on Solscan
                <IconExternalLink aria-hidden className="size-3" />
              </a>
            ))}
          </div>
        ) : null}
      </div>

      <div className="flex gap-2">
        <Button
          size="lg"
          className={cn("h-10 flex-1")}
          onClick={primary.onClick}
          disabled={primary.disabled}
          aria-busy={pending || undefined}
          aria-describedby={errorId}
        >
          {primary.label}
        </Button>
        {phase.kind === "failed" ? (
          <Button
            size="lg"
            variant="outline"
            className="h-10"
            onClick={() => {
              const req = currentRequest()
              if (req) withTerms(() => void review(req, step))
            }}
          >
            Retry
          </Button>
        ) : null}
      </div>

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
    </div>
  )
}
