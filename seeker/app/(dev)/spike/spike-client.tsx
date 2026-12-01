"use client"

// Compat-spike dev UI (design.md §9). Proves both SDKs bundle in a server
// route ("Build on server") and a client component ("Build in browser"), and
// that both protocols' wire formats flow through the one Signing_Path
// ("Sign & send"). Functional only -- see design.md "Scope for this phase".

import BN from "bn.js"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { xstockBySymbol, type LaunchTicker } from "@/lib/jupiter/xstocks"
import { useActiveSolanaWallet } from "@/lib/privy/wallet"
import { useSignAndSend } from "@/lib/privy/sign"
import { getConnection } from "@/lib/solana/connection"
import { clampPriorityFee } from "@/lib/solana/priority-fee"
import type { BuiltTransaction } from "@/lib/solana/send-confirm"
import {
  base64ToBytes,
  inspectWireTx,
  type WireTxInfo,
} from "@/lib/solana/tx-bytes"

type SpikeProtocol = "kamino" | "jupiter"

// Tickers Kamino and Jupiter Lend both list, so either protocol can build a
// demo tx for the same collateral.
const DEMO_TICKERS: readonly LaunchTicker[] = ["TSLAx", "SPYx", "QQQx", "NVDAx"]

// Borrow-only: no collateral deposited, a small USDC draw. Keeps the demo
// build simple for both protocols (see Task_Card note on collateralAtomic ===
// 0n / BN(0)).
const DEMO_COLLATERAL_ATOMIC = "0"
const DEMO_BORROW_USDC_ATOMIC = "1000000" // 1 USDC (6 decimals)

const JUPITER_SPIKE_COMPUTE_UNIT_LIMIT = 400_000

interface BuildOutcome {
  txs: BuiltTransaction[]
  info: WireTxInfo[]
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

async function buildOnServer(
  protocol: SpikeProtocol,
  owner: string,
  ticker: LaunchTicker
): Promise<BuildOutcome> {
  const res = await fetch("/api/spike/build", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      protocol,
      owner,
      ticker,
      collateralAtomic: DEMO_COLLATERAL_ATOMIC,
      borrowUsdcAtomic: DEMO_BORROW_USDC_ATOMIC,
    }),
  })
  const body = (await res.json()) as BuildOutcome | { error: string }
  if (!res.ok) {
    throw new Error("error" in body ? body.error : `HTTP ${res.status}`)
  }
  return body as BuildOutcome
}

// Jupiter only. klend-sdk is server-only: it does a bare `require('fs')`, so
// it's listed in `serverExternalPackages` and can't be imported from a client
// component at all (compat spike result, design.md §9 fallback 1). Kamino
// therefore has no "build in browser" path -- use "Build on server".
async function buildInBrowser(
  owner: string,
  ticker: LaunchTicker
): Promise<BuildOutcome> {
  const xstock = xstockBySymbol(ticker)
  // Dynamic import proves @jup-ag/lend bundles in a client component too.
  const { buildOperateTx, vaultByCollateralMint } =
    await import("@/lib/jupiter/borrow")
  const vault = xstock ? vaultByCollateralMint(xstock.mint) : undefined
  if (!vault) {
    throw new Error(`No Jupiter Lend vault for ${ticker}`)
  }
  const priorityMicroLamports = clampPriorityFee(
    null,
    JUPITER_SPIKE_COMPUTE_UNIT_LIMIT
  )
  const result = await buildOperateTx({
    vaultId: vault.vaultId,
    positionId: 0,
    collateralDeltaAtomic: new BN(DEMO_COLLATERAL_ATOMIC),
    debtDeltaAtomic: new BN(DEMO_BORROW_USDC_ATOMIC),
    signerAddress: owner,
    connection: getConnection(),
    priorityMicroLamports,
    computeUnitLimit: JUPITER_SPIKE_COMPUTE_UNIT_LIMIT,
    label: "spike-browser-operate",
  })
  const info = [inspectWireTx(base64ToBytes(result.transaction))]
  return { txs: [result], info }
}

function WireTxInfoTable({ info }: { info: WireTxInfo[] }) {
  if (info.length === 0) return null
  return (
    <table className="mt-2 border-collapse text-xs">
      <thead>
        <tr>
          <th className="border px-2 py-1 text-left">#</th>
          <th className="border px-2 py-1 text-left">version</th>
          <th className="border px-2 py-1 text-left">feePayer</th>
          <th className="border px-2 py-1 text-left">recentBlockhash</th>
          <th className="border px-2 py-1 text-left">sigs</th>
          <th className="border px-2 py-1 text-left">ixs</th>
          <th className="border px-2 py-1 text-left">bytes</th>
        </tr>
      </thead>
      <tbody>
        {info.map((tx, i) => (
          <tr key={i}>
            <td className="border px-2 py-1">{i}</td>
            <td className="border px-2 py-1">{tx.version}</td>
            <td className="border px-2 py-1 font-mono">{tx.feePayer}</td>
            <td className="border px-2 py-1 font-mono">{tx.recentBlockhash}</td>
            <td className="border px-2 py-1">{tx.numRequiredSignatures}</td>
            <td className="border px-2 py-1">{tx.instructionCount}</td>
            <td className="border px-2 py-1">{tx.byteLength}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function SpikeClient() {
  const { active } = useActiveSolanaWallet()
  const signAndSend = useSignAndSend()

  const [protocol, setProtocol] = useState<SpikeProtocol>("kamino")
  const [ticker, setTicker] = useState<LaunchTicker>("TSLAx")

  const [serverInfo, setServerInfo] = useState<WireTxInfo[] | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const [serverLoading, setServerLoading] = useState(false)

  const [browserInfo, setBrowserInfo] = useState<WireTxInfo[] | null>(null)
  const [browserError, setBrowserError] = useState<string | null>(null)
  const [browserLoading, setBrowserLoading] = useState(false)

  const [lastBuilt, setLastBuilt] = useState<BuiltTransaction[] | null>(null)
  const [signResult, setSignResult] = useState<string | null>(null)
  const [signError, setSignError] = useState<string | null>(null)
  const [signing, setSigning] = useState(false)

  const owner = active?.address ?? null

  const handleBuildOnServer = async () => {
    if (!owner) return
    setServerLoading(true)
    setServerError(null)
    try {
      const { txs, info } = await buildOnServer(protocol, owner, ticker)
      setServerInfo(info)
      setLastBuilt(txs)
    } catch (err) {
      setServerError(errorMessage(err))
    } finally {
      setServerLoading(false)
    }
  }

  const handleBuildInBrowser = async () => {
    if (!owner) return
    setBrowserLoading(true)
    setBrowserError(null)
    try {
      const { txs, info } = await buildInBrowser(owner, ticker)
      setBrowserInfo(info)
      setLastBuilt(txs)
    } catch (err) {
      setBrowserError(errorMessage(err))
    } finally {
      setBrowserLoading(false)
    }
  }

  const handleSignAndSend = async () => {
    if (!active || !lastBuilt || lastBuilt.length === 0) return
    const confirmed = window.confirm(
      `Sign and send ${lastBuilt.length} transaction(s) for ${protocol} / ${ticker}? This is a real on-chain send.`
    )
    if (!confirmed) return
    setSigning(true)
    setSignError(null)
    setSignResult(null)
    try {
      const signatures = await signAndSend(
        lastBuilt.map((tx) => ({
          transaction: tx.transaction,
          window: {
            blockhash: tx.blockhash,
            lastValidBlockHeight: tx.lastValidBlockHeight,
          },
        }))
      )
      setSignResult(signatures.join(", "))
    } catch (err) {
      setSignError(errorMessage(err))
    } finally {
      setSigning(false)
    }
  }

  return (
    <div className="flex min-h-svh flex-col gap-4 p-6 text-sm">
      <h1 className="font-medium">Compat spike</h1>
      <p>
        Dev-only. Builds a borrow-only demo transaction for the selected
        protocol/ticker and shows the wire tx info. Not styled -- functional
        only.
      </p>

      <div className="flex gap-4">
        <label className="flex items-center gap-2">
          Protocol
          <select
            className="border px-1 py-0.5"
            value={protocol}
            onChange={(e) => setProtocol(e.target.value as SpikeProtocol)}
          >
            <option value="kamino">kamino</option>
            <option value="jupiter">jupiter</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          Ticker
          <select
            className="border px-1 py-0.5"
            value={ticker}
            onChange={(e) => setTicker(e.target.value as LaunchTicker)}
          >
            {DEMO_TICKERS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="font-mono text-xs">
        owner: {owner ?? "(connect a wallet)"}
      </p>

      <div className="flex flex-col gap-2">
        <div>
          <Button
            type="button"
            disabled={!owner || serverLoading}
            onClick={handleBuildOnServer}
          >
            {serverLoading ? "Building on server..." : "Build on server"}
          </Button>
          {serverError && <p className="text-destructive">{serverError}</p>}
          {serverInfo && <WireTxInfoTable info={serverInfo} />}
        </div>

        <div>
          <Button
            type="button"
            disabled={!owner || browserLoading || protocol === "kamino"}
            onClick={handleBuildInBrowser}
          >
            {browserLoading
              ? "Building in browser..."
              : "Build in browser (Jupiter only)"}
          </Button>
          {protocol === "kamino" && (
            <p className="text-muted-foreground">
              klend-sdk is server-only (bare `require(&apos;fs&apos;)`, so it is
              in serverExternalPackages). Use &quot;Build on server&quot;.
            </p>
          )}
          {browserError && <p className="text-destructive">{browserError}</p>}
          {browserInfo && <WireTxInfoTable info={browserInfo} />}
        </div>

        <div>
          <Button
            type="button"
            disabled={!active || !lastBuilt || signing}
            onClick={handleSignAndSend}
          >
            {signing ? "Signing & sending..." : "Sign & send via Signing_Path"}
          </Button>
          {!active && (
            <p className="text-muted-foreground">
              Connect a wallet to sign and send.
            </p>
          )}
          {signError && <p className="text-destructive">{signError}</p>}
          {signResult && <p className="font-mono">signatures: {signResult}</p>}
        </div>
      </div>
    </div>
  )
}
