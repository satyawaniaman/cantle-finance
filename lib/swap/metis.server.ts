import "server-only"

// Jupiter Metis swap (design §13.1): `/quote`, then `/swap-instructions`,
// then Cantle composes the v0 transaction with its own compute-budget ixs.
// Only the Metis endpoints are called. The platform fee is quoted only when the
// caller passes a fee account (the treasury ATA of the direction-aware fee mint).
import {
  PublicKey,
  type AddressLookupTableAccount,
  type Connection,
} from "@solana/web3.js"

import { serverEnv } from "@/lib/env/server"
import { ApiError } from "@/lib/errors/messages"
import { logWarn } from "@/lib/errors/redact"
import { composeV0, type PriorityInput } from "@/lib/solana/compose"
import type { BuiltTransaction } from "@/lib/solana/send-confirm"
import { TxTooLargeError } from "@/lib/solana/tx-too-large"
import {
  metisQuoteSchema,
  orderedSwapIxs,
  swapCuLimit,
  swapInstructionsSchema,
  type MetisQuote,
  type SwapInstructions,
} from "@/lib/swap/metis"

export const METIS_BASE = "https://api.jup.ag/swap/v1"
const TIMEOUT_MS = 8_000
const RETRY_DELAY_MS = 1_000
const MAX_ACCOUNTS = [48, 32] as const

function headers(): Record<string, string> {
  const h: Record<string, string> = {
    accept: "application/json",
    "content-type": "application/json",
  }
  if (serverEnv.JUPITER_API_KEY) h["x-api-key"] = serverEnv.JUPITER_API_KEY
  return h
}

/** 4xx → 422 `no_route` with Jupiter's message (≤ 200 chars); else 502. */
async function metisFetch(path: string, init?: RequestInit): Promise<unknown> {
  const route = path.split("?")[0]
  let last = "network"
  // A 429, a 5xx or a network error is retried once after 1 s.
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, RETRY_DELAY_MS))
    let res: Response
    try {
      res = await fetch(`${METIS_BASE}${path}`, {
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
      throw new ApiError("no_route", 422, { detail: msg.slice(0, 200) })
    }
  }
  logWarn("swap", `metis ${route} failed (${last})`)
  throw new ApiError("venue_error", 502)
}

export interface QuoteArgs {
  inputMint: string
  outputMint: string
  amountAtomic: bigint
  slippageBps: number
  /** 0 = no platform fee. */
  platformFeeBps: number
  maxAccounts?: number
}

/** The parsed fields Cantle reads, and the untouched response for `/swap-instructions`. */
export async function metisQuote(
  a: QuoteArgs
): Promise<MetisQuote & { raw: unknown }> {
  const params = new URLSearchParams({
    inputMint: a.inputMint,
    outputMint: a.outputMint,
    amount: a.amountAtomic.toString(),
    slippageBps: String(a.slippageBps),
    swapMode: "ExactIn",
    instructionVersion: "V2",
    restrictIntermediateTokens: "true",
    maxAccounts: String(a.maxAccounts ?? MAX_ACCOUNTS[0]),
  })
  if (a.platformFeeBps > 0)
    params.set("platformFeeBps", String(a.platformFeeBps))
  const raw = await metisFetch(`/quote?${params.toString()}`)
  const parsed = metisQuoteSchema.safeParse(raw)
  if (!parsed.success) {
    logWarn("swap", "metis /quote response did not parse")
    throw new ApiError("venue_error", 502)
  }
  // zod strips nested unknown keys, so Jupiter gets its own object back.
  return { ...parsed.data, raw }
}

async function lookupTables(
  connection: Connection,
  addresses: readonly string[]
): Promise<AddressLookupTableAccount[]> {
  const out: AddressLookupTableAccount[] = []
  for (const a of addresses) {
    const res = await connection.getAddressLookupTable(new PublicKey(a))
    if (res.value) out.push(res.value)
  }
  return out
}

/** `/swap-instructions` for a quote, plus its lookup tables. */
export async function swapInstructions(
  quote: MetisQuote & { raw: unknown },
  owner: string,
  feeAccount: string | null,
  connection: Connection
): Promise<{ ixs: SwapInstructions; luts: AddressLookupTableAccount[] }> {
  const parsed = swapInstructionsSchema.safeParse(
    await metisFetch("/swap-instructions", {
      method: "POST",
      body: JSON.stringify({
        quoteResponse: quote.raw,
        userPublicKey: owner,
        ...(feeAccount ? { feeAccount } : {}),
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
      }),
    })
  )
  if (!parsed.success) {
    logWarn("swap", "metis /swap-instructions response did not parse")
    throw new ApiError("venue_error", 502)
  }
  const luts = await lookupTables(
    connection,
    parsed.data.addressLookupTableAddresses
  )
  return { ixs: parsed.data, luts }
}

export interface SwapBuildArgs {
  owner: string
  inputMint: string
  outputMint: string
  amountAtomic: bigint
  slippageBps: number
  /** The platform fee bps to quote with when `feeAccount` is set. */
  feeBps: number
  /** Token account of the output mint that receives the fee, or null. */
  feeAccount: string | null
  connection: Connection
  priority: PriorityInput
}

export interface SwapBuildOutput {
  quote: MetisQuote
  tx: BuiltTransaction
  bytes: number
  cuLimit: number
  priorityMicroLamports: bigint
  /** Instruction group sizes of the `/swap-instructions` response (sim print). */
  groups: { other: number; setup: number; cleanup: number; luts: number }
}

/**
 * Quote (always fresh, server side), fetch the instructions, compose. Over
 * 1232 bytes at `maxAccounts=48` → re-quote once at 32 → still over →
 * TxTooLargeError (stepMode false).
 */
export async function buildSwapTx(a: SwapBuildArgs): Promise<SwapBuildOutput> {
  const feeBps = a.feeAccount ? a.feeBps : 0
  let lastTooLarge: TxTooLargeError | null = null
  for (const maxAccounts of MAX_ACCOUNTS) {
    const quote = await metisQuote({
      inputMint: a.inputMint,
      outputMint: a.outputMint,
      amountAtomic: a.amountAtomic,
      slippageBps: a.slippageBps,
      platformFeeBps: feeBps,
      maxAccounts,
    })
    const { ixs, luts } = await swapInstructions(
      quote,
      a.owner,
      feeBps > 0 ? a.feeAccount : null,
      a.connection
    )
    const cuLimit = swapCuLimit(ixs)
    try {
      const composed = await composeV0({
        owner: a.owner,
        ixs: orderedSwapIxs(ixs),
        cuLimit,
        priority: a.priority,
        luts,
        connection: a.connection,
        builder: "jupiter:swap",
        venueUrl: "https://jup.ag",
        protocol: "jupiter",
        label: "swap",
      })
      return {
        quote,
        tx: composed.tx,
        bytes: composed.bytes,
        cuLimit,
        priorityMicroLamports: composed.priorityMicroLamports,
        groups: {
          other: ixs.otherInstructions.length,
          setup: ixs.setupInstructions.length,
          cleanup: ixs.cleanupInstruction ? 1 : 0,
          luts: luts.length,
        },
      }
    } catch (err) {
      if (!(err instanceof TxTooLargeError)) throw err
      lastTooLarge = err
    }
  }
  throw lastTooLarge!
}
