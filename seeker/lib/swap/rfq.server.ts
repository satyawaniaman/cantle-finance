import "server-only"

// Network boundary for Jupiter Swap V2 `/order` + `/execute`. These are the
// only Cantle callers of the meta-aggregator. Errors never echo response
// bodies or API keys; parsing is zod strict at the boundary.
import { serverEnv } from "@/lib/env/server"
import { ApiError } from "@/lib/errors/messages"
import { logWarn } from "@/lib/errors/redact"
import {
  rfqOrderError,
  swapV2ExecuteSchema,
  swapV2OrderSchema,
  type SwapV2Execute,
  type SwapV2Order,
} from "@/lib/swap/rfq"

export const SWAP_V2_BASE = "https://api.jup.ag/swap/v2"
const TIMEOUT_MS = 8_000
const RETRY_DELAY_MS = 1_000

function headers(): Record<string, string> {
  const h: Record<string, string> = {
    accept: "application/json",
    "content-type": "application/json",
  }
  if (serverEnv.JUPITER_API_KEY) h["x-api-key"] = serverEnv.JUPITER_API_KEY
  return h
}

async function swapV2Fetch(
  path: string,
  init?: RequestInit,
  noRouteDetail = true
): Promise<unknown> {
  const route = path.split("?")[0]
  let last = "network"
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, RETRY_DELAY_MS))
    let res: Response
    try {
      res = await fetch(`${SWAP_V2_BASE}${path}`, {
        ...init,
        headers: headers(),
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
    } catch {
      last = "network"
      continue
    }
    const body: unknown = await res.json().catch(() => null)
    if (res.ok) return body
    last = String(res.status)
    if (res.status >= 400 && res.status < 500 && res.status !== 429) {
      const msg =
        body && typeof body === "object" && "error" in body
          ? String((body as { error: unknown }).error)
          : "No route found"
      if (noRouteDetail) {
        throw new ApiError("no_route", 422, { detail: msg.slice(0, 200) })
      }
      throw new ApiError("venue_error", 502)
    }
  }
  logWarn("swap", `swap-v2 ${route} failed (${last})`)
  throw new ApiError("venue_error", 502)
}

export interface SwapV2OrderArgs {
  inputMint: string
  outputMint: string
  amountAtomic: bigint
  slippageBps: number
  /** Required for an executable transaction; omitted for quote-only reads. */
  taker?: string
}

export async function fetchSwapV2Order(
  args: SwapV2OrderArgs
): Promise<SwapV2Order> {
  const params = new URLSearchParams({
    inputMint: args.inputMint,
    outputMint: args.outputMint,
    amount: args.amountAtomic.toString(),
    slippageBps: String(args.slippageBps),
    swapMode: "ExactIn",
  })
  if (args.taker) params.set("taker", args.taker)
  const raw = await swapV2Fetch(`/order?${params.toString()}`)
  const parsed = swapV2OrderSchema.safeParse(raw)
  if (!parsed.success) {
    logWarn("swap", "swap-v2 /order response did not parse")
    throw new ApiError("venue_error", 502)
  }
  const order = parsed.data
  if (args.taker) {
    if (order.transaction === "") {
      throw new ApiError("no_route", 422, {
        detail: rfqOrderError(order).slice(0, 200),
      })
    }
    if (!order.transaction) {
      logWarn("swap", "swap-v2 /order omitted an executable transaction")
      throw new ApiError("venue_error", 502)
    }
  }
  return order
}

export async function executeSwapV2Order(args: {
  signedTransaction: string
  requestId: string
  lastValidBlockHeight?: number | null
}): Promise<SwapV2Execute> {
  const raw = await swapV2Fetch(
    "/execute",
    {
      method: "POST",
      body: JSON.stringify({
        signedTransaction: args.signedTransaction,
        requestId: args.requestId,
        ...(args.lastValidBlockHeight
          ? { lastValidBlockHeight: String(args.lastValidBlockHeight) }
          : {}),
      }),
    },
    false
  )
  const parsed = swapV2ExecuteSchema.safeParse(raw)
  if (!parsed.success) {
    logWarn("swap", "swap-v2 /execute response did not parse")
    throw new ApiError("venue_error", 502)
  }
  return parsed.data
}
