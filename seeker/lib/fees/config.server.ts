import "server-only"

// Treasury and fee config for every builder and preview (design §12.2).
//
// - treasury = CANTLE_TREASURY when it is a 32-byte base58 address (no
//   on-curve check: a Squads vault is a PDA). Unset or invalid → null → both
//   fees 0 and the Kamino referrer omitted; one warning per process.
// - bps from CANTLE_BORROW_FEE_BPS (default 10) and CANTLE_SWAP_FEE_BPS
//   (default 20) via parseFeeBps.
// - The treasury ATA of every fee mint, and every Token-2022 fee mint
//   account, are fetched with getMultipleAccountsInfo (≤ 100 keys per call)
//   and cached per instance for 5 minutes. A refresh error keeps the last
//   good snapshot; with none yet, fees are disabled for that request.
import { PublicKey, type Connection } from "@solana/web3.js"

import { serverEnv } from "@/lib/env/server"
import { logWarn } from "@/lib/errors/redact"
import {
  buildFeeConfig,
  EMPTY_FEE_SNAPSHOT,
  type FeeMint,
  type FeeSnapshot,
} from "@/lib/fees/config"
import { parseFeeBps, softBase58 } from "@/lib/fees/env-parse"
import { isTokenAccountFrozen } from "@/lib/fees/mint-extensions"
import type { FeeConfig } from "@/lib/fees/types"
import { XSTOCKS } from "@/lib/jupiter/xstocks"
import { executableVariants } from "@/lib/stocks/registry"
import { KAMINO_MAIN_RESERVES } from "@/lib/kamino/reserves"
import { getAssociatedTokenAddress, tokenProgramId } from "@/lib/solana/ata"
import { swapTokens } from "@/lib/swap/tokens"
import {
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  USDC_MINT,
} from "@/lib/solana/constants"

export const DEFAULT_BORROW_FEE_BPS = 10
export const DEFAULT_SWAP_FEE_BPS = 20
export const FEE_SNAPSHOT_TTL_MS = 5 * 60 * 1000
const MAX_KEYS_PER_CALL = 100

/**
 * Every mint a Cantle fee can be charged in: registered debt mints and swap
 * tokens. Units that add a registry (Kamino Main reserves, SWAP_TOKENS)
 * extend this list.
 */
export function feeMints(): FeeMint[] {
  const mints: FeeMint[] = [{ mint: USDC_MINT, tokenProgram: TOKEN_PROGRAM_ID }]
  for (const x of XSTOCKS) {
    mints.push({ mint: x.mint, tokenProgram: tokenProgramId(x.tokenProgram) })
  }
  // Kamino Main debt mints. The registry reads each reserve's token program
  // live, so both programs are listed; a builder asks `feeAtaFor` with the
  // live program, and the other variant is never consulted.
  for (const r of KAMINO_MAIN_RESERVES) {
    mints.push({ mint: r.mint, tokenProgram: TOKEN_PROGRAM_ID })
    mints.push({ mint: r.mint, tokenProgram: TOKEN_2022_PROGRAM_ID })
  }
  // Swap fee mints. Stock buys use input cash mints and stock sells use
  // output cash mints, but every executable stock mint is still enumerated so
  // mintFeeBlockers is evaluated for stock→stock and stock-denominated edges.
  for (const s of swapTokens()) {
    mints.push({ mint: s.mint, tokenProgram: tokenProgramId(s.tokenProgram) })
  }
  for (const variant of executableVariants()) {
    mints.push({ mint: variant.address, tokenProgram: TOKEN_2022_PROGRAM_ID })
  }
  const seen = new Set<string>()
  return mints.filter((m) => {
    const key = `${m.mint}:${m.tokenProgram}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

const warned = new Set<string>()
function warnOnce(key: string, ...parts: unknown[]): void {
  if (warned.has(key)) return
  warned.add(key)
  logWarn("fees", ...parts)
}

function readTreasury(): string | null {
  const raw = serverEnv.CANTLE_TREASURY
  const treasury = softBase58(raw, "CANTLE_TREASURY") ?? null
  if (treasury === null && !raw) {
    warnOnce("treasury", "CANTLE_TREASURY is not set; Cantle fees are disabled")
  }
  return treasury
}

async function getAccounts(
  connection: Connection,
  keys: string[]
): Promise<Map<string, Uint8Array | null>> {
  const out = new Map<string, Uint8Array | null>()
  for (let i = 0; i < keys.length; i += MAX_KEYS_PER_CALL) {
    const batch = keys.slice(i, i + MAX_KEYS_PER_CALL)
    const infos = await connection.getMultipleAccountsInfo(
      batch.map((k) => new PublicKey(k)),
      "confirmed"
    )
    batch.forEach((k, j) => {
      const info = infos[j]
      out.set(k, info ? new Uint8Array(info.data) : null)
    })
  }
  return out
}

async function fetchSnapshot(
  connection: Connection,
  treasury: string,
  mints: readonly FeeMint[]
): Promise<FeeSnapshot> {
  const ataKeys = mints.map((m) =>
    getAssociatedTokenAddress(treasury, m.mint, m.tokenProgram)
  )
  const t22Mints = mints
    .filter((m) => m.tokenProgram === TOKEN_2022_PROGRAM_ID)
    .map((m) => m.mint)
  const [accounts, epoch] = await Promise.all([
    getAccounts(connection, [...new Set([...ataKeys, ...t22Mints])]),
    connection.getEpochInfo("confirmed"),
  ])

  const atas = new Map<string, { exists: boolean; frozen: boolean }>()
  for (const key of ataKeys) {
    const data = accounts.get(key) ?? null
    atas.set(key, {
      exists: data !== null,
      frozen: data !== null && isTokenAccountFrozen(data),
    })
  }
  const mintData = new Map<string, Uint8Array>()
  for (const mint of t22Mints) {
    const data = accounts.get(mint)
    if (data) mintData.set(mint, data)
  }
  return { atas, mints: mintData, currentEpoch: BigInt(epoch.epoch) }
}

let cached: { key: string; at: number; snapshot: FeeSnapshot } | null = null
let inFlight: Promise<FeeSnapshot> | null = null

async function snapshotFor(
  connection: Connection,
  treasury: string,
  mints: readonly FeeMint[]
): Promise<FeeSnapshot> {
  const key = `${treasury}|${mints.map((m) => m.mint).join(",")}`
  if (cached && cached.key === key) {
    if (Date.now() - cached.at < FEE_SNAPSHOT_TTL_MS) return cached.snapshot
  }
  inFlight ??= fetchSnapshot(connection, treasury, mints)
    .then((snapshot) => {
      cached = { key, at: Date.now(), snapshot }
      return snapshot
    })
    .finally(() => {
      inFlight = null
    })
  try {
    return await inFlight
  } catch (err) {
    if (cached && cached.key === key) {
      logWarn(
        "fees",
        "fee account refresh failed; using the last snapshot:",
        err
      )
      return cached.snapshot
    }
    logWarn("fees", "fee account refresh failed; fees disabled:", err)
    return EMPTY_FEE_SNAPSHOT
  }
}

export async function getFeeConfig(
  connection: Connection,
  mints: readonly FeeMint[] = feeMints()
): Promise<FeeConfig> {
  const treasury = readTreasury()
  const borrowFeeBps = parseFeeBps(
    serverEnv.CANTLE_BORROW_FEE_BPS,
    DEFAULT_BORROW_FEE_BPS,
    "CANTLE_BORROW_FEE_BPS"
  )
  const swapFeeBps = parseFeeBps(
    serverEnv.CANTLE_SWAP_FEE_BPS,
    DEFAULT_SWAP_FEE_BPS,
    "CANTLE_SWAP_FEE_BPS"
  )
  const snapshot =
    treasury === null
      ? EMPTY_FEE_SNAPSHOT
      : await snapshotFor(connection, treasury, mints)

  return buildFeeConfig({
    treasury,
    borrowFeeBps,
    swapFeeBps,
    snapshot,
    // Mint addresses are public.
    onDisabled: (mint, reason) =>
      warnOnce(`mint:${mint}`, `fee disabled for ${mint}: ${reason}`),
  })
}
