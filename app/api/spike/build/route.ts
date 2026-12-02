// Compat spike (design.md §9): builds an unsigned transaction for either
// protocol server-side and returns its BuiltTransaction plus WireTxInfo, so
// the /spike dev page can prove both SDKs bundle server-side and that both
// wire formats flow through the one Signing_Path. Statically imports
// @/lib/kamino/sdk and @/lib/jupiter/borrow (never dynamically) -- that
// static import is what proves server-side bundling.
import BN from "bn.js"
import { NextResponse } from "next/server"

import { withServerMetrics } from "@/lib/analytics/server"
import { clientEnv } from "@/lib/env/client"
import { serverEnv } from "@/lib/env/server"
import { buildOperateTx, vaultByCollateralMint } from "@/lib/jupiter/borrow"
import {
  LAUNCH_TICKERS,
  xstockBySymbol,
  type LaunchTicker,
} from "@/lib/jupiter/xstocks"
import {
  KAMINO_USDC_BORROW,
  kaminoCollateralBySymbol,
} from "@/lib/kamino/reserves"
import {
  buildKaminoAction,
  KAMINO_DEFAULT_COMPUTE_UNIT_LIMIT,
} from "@/lib/kamino/sdk"
import {
  getServerConnection,
  getServerMeter,
} from "@/lib/solana/connection.server"
import { clampPriorityFee } from "@/lib/solana/priority-fee"
import type { BuiltTransaction } from "@/lib/solana/send-confirm"
import {
  base64ToBytes,
  inspectWireTx,
  type WireTxInfo,
} from "@/lib/solana/tx-bytes"

const ROUTE = "api/spike/build"

// Compute-unit limit for the Jupiter operate ix in this spike. Kamino has its
// own default (KAMINO_DEFAULT_COMPUTE_UNIT_LIMIT); Jupiter's operate ix is
// lighter, so a smaller ceiling is plenty here.
const JUPITER_SPIKE_COMPUTE_UNIT_LIMIT = 400_000

type SpikeProtocol = "kamino" | "jupiter"

interface SpikeRequestBody {
  protocol: SpikeProtocol
  owner: string
  ticker: LaunchTicker
  collateralAtomic: string
  borrowUsdcAtomic: string
}

interface SpikeResponseBody {
  txs: BuiltTransaction[]
  info: WireTxInfo[]
}

function isLaunchTicker(value: unknown): value is LaunchTicker {
  return (
    typeof value === "string" &&
    (LAUNCH_TICKERS as readonly string[]).includes(value)
  )
}

function isAtomicString(value: unknown): value is string {
  return typeof value === "string" && /^\d+$/.test(value)
}

function parseBody(raw: unknown): SpikeRequestBody {
  if (raw === null || typeof raw !== "object") {
    throw new Error("Request body must be a JSON object")
  }
  const { protocol, owner, ticker, collateralAtomic, borrowUsdcAtomic } =
    raw as Record<string, unknown>

  if (protocol !== "kamino" && protocol !== "jupiter") {
    throw new Error('protocol must be "kamino" or "jupiter"')
  }
  if (typeof owner !== "string" || owner.length === 0) {
    throw new Error("owner must be a non-empty base58 address string")
  }
  if (!isLaunchTicker(ticker)) {
    throw new Error(`ticker must be one of ${LAUNCH_TICKERS.join(", ")}`)
  }
  if (!isAtomicString(collateralAtomic)) {
    throw new Error("collateralAtomic must be a decimal string")
  }
  if (!isAtomicString(borrowUsdcAtomic)) {
    throw new Error("borrowUsdcAtomic must be a decimal string")
  }

  return { protocol, owner, ticker, collateralAtomic, borrowUsdcAtomic }
}

async function buildKamino(
  body: SpikeRequestBody
): Promise<BuiltTransaction[]> {
  const collateral = kaminoCollateralBySymbol(body.ticker)
  if (!collateral) {
    throw new Error(`No Kamino collateral reserve for ${body.ticker}`)
  }
  const collateralAtomic = BigInt(body.collateralAtomic)
  const borrow = {
    action: "borrow" as const,
    reserve: KAMINO_USDC_BORROW.reserve,
    amountAtomic: BigInt(body.borrowUsdcAtomic),
    max: false,
  }
  // The launch builder, with the spike's floor-only priority price and no
  // Cantle fee or referrer.
  const out = await buildKaminoAction({
    market: "kamino-xstocks",
    owner: body.owner,
    legs:
      collateralAtomic === 0n
        ? [borrow]
        : [
            {
              action: "deposit",
              reserve: collateral.reserve,
              amountAtomic: collateralAtomic,
              max: false,
            },
            borrow,
          ],
    referrer: null,
    fee: null,
    rpcUrl: serverEnv.SOLANA_RPC_URL,
    meter: getServerMeter(),
    route: ROUTE,
    priority: async (_keys, limit) => clampPriorityFee(null, limit),
    computeUnitLimit: KAMINO_DEFAULT_COMPUTE_UNIT_LIMIT,
  })
  return out.txs
}

async function buildJupiter(
  body: SpikeRequestBody
): Promise<BuiltTransaction[]> {
  const xstock = xstockBySymbol(body.ticker)
  const vault = xstock ? vaultByCollateralMint(xstock.mint) : undefined
  if (!vault) {
    throw new Error(`No Jupiter Lend vault for ${body.ticker}`)
  }
  // positionId 0 = create a new position alongside this first operation. A
  // build-only spike never sends this, so a fresh position each call is fine.
  const result = await buildOperateTx({
    vaultId: vault.vaultId,
    positionId: 0,
    collateralDeltaAtomic: new BN(body.collateralAtomic),
    debtDeltaAtomic: new BN(body.borrowUsdcAtomic),
    signerAddress: body.owner,
    connection: getServerConnection(),
    priority: async (_keys, limit) => clampPriorityFee(null, limit),
    computeUnitLimit: JUPITER_SPIKE_COMPUTE_UNIT_LIMIT,
    label: "spike-operate",
  })
  return [
    {
      transaction: result.transaction,
      blockhash: result.blockhash,
      lastValidBlockHeight: result.lastValidBlockHeight,
      protocol: result.protocol,
      label: result.label,
    },
  ]
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

async function handler(req: Request): Promise<Response> {
  // Dev-only surface: same production gate as the /spike page.
  if (clientEnv.NEXT_PUBLIC_APP_ENV === "production") {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  let rawBody: unknown
  let protocol = "unknown"
  try {
    rawBody = await req.json()
    if (
      rawBody !== null &&
      typeof rawBody === "object" &&
      "protocol" in rawBody
    ) {
      const p = (rawBody as Record<string, unknown>).protocol
      if (typeof p === "string") protocol = p
    }

    const body = parseBody(rawBody)
    protocol = body.protocol

    const txs =
      body.protocol === "kamino"
        ? await buildKamino(body)
        : await buildJupiter(body)
    const info = txs.map((tx) => inspectWireTx(base64ToBytes(tx.transaction)))
    const response: SpikeResponseBody = { txs, info }
    return NextResponse.json(response)
  } catch (err) {
    return NextResponse.json(
      { error: errorMessage(err), protocol },
      { status: 502 }
    )
  }
}

export const POST = withServerMetrics(ROUTE, handler)
