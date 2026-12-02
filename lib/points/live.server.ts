import "server-only"

// Live reads for settlement (design §14.5): every leg a wallet holds now,
// per position key, with USD for netting. Kamino is batched across wallets
// (one market load, `loadAll` in chunks of 100); Jupiter vaults, Earn and
// staking are read per wallet. A failed read fails every wallet that needs
// it: settlement never runs on part of a wallet.
import type { Connection } from "@solana/web3.js"

import { serverEnv } from "@/lib/env/server"
import { logWarn } from "@/lib/errors/redact"
import { fetchUsdPrices } from "@/lib/jupiter/api.server"
import { fetchPositionState, vaultById } from "@/lib/jupiter/borrow"
import { earnTokenByJlToken } from "@/lib/jupiter/earn-tokens"
import { readEarnPosition } from "@/lib/jupiter/earn"
import { oraclePriceToScaled } from "@/lib/kamino/price"
import type { KaminoMarketKey } from "@/lib/kamino/reserves"
import { readKaminoObligationsBatch } from "@/lib/kamino/sdk"
import { groupOf, type LiveLeg } from "@/lib/points/net"
import { legUsdMicro } from "@/lib/points/rules"
import { getStakingClient } from "@/lib/staking/client.server"
import {
  getServerConnection,
  getServerMeter,
  getServerRpcRoute,
} from "@/lib/solana/connection.server"
import { swapTokens } from "@/lib/swap/tokens"

export interface WalletKeys {
  wallet: string
  keys: readonly { positionKey: string; side: LiveLeg["side"]; mint: string }[]
  nfts: readonly { positionKey: string; nftId: number; positionMint: string }[]
}

export type WalletLive =
  { ok: true; legs: LiveLeg[] } | { ok: false; reason: "live_read_failed" }

const KAMINO_MARKET_IDS: readonly KaminoMarketKey[] = [
  "kamino-xstocks",
  "kamino-main",
]

function decimalsOf(mint: string): number | null {
  return swapTokens().find((t) => t.mint === mint)?.decimals ?? null
}

async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++
        out[i] = await fn(items[i])
      }
    })
  )
  return out
}

/** Live atomic amount per key for one wallet's Jupiter, Earn and staking keys. */
async function readOtherVenues(
  w: WalletKeys,
  connection: Connection
): Promise<Map<string, bigint>> {
  const out = new Map<string, bigint>()
  for (const key of w.keys) {
    const parts = key.positionKey.split(":")
    if (parts[0] === "jupiter-lend" && parts[1] === "vault") {
      const vault = vaultById(Number(parts[2]))
      if (!vault) continue
      const nfts = w.nfts.filter((n) => n.positionKey === key.positionKey)
      // Only NFTs whose position mint the wallet still holds count.
      const held = await heldMints(w.wallet, connection)
      let total = 0n
      for (const n of nfts) {
        if (!held.has(n.positionMint)) continue
        const state = await fetchPositionState(vault, n.nftId, connection)
        if (!state || state.isLiquidated) continue
        total += BigInt(
          (key.side === "debt"
            ? state.debtAtomic
            : state.collateralAtomic
          ).toString()
        )
      }
      out.set(key.positionKey, total)
    } else if (parts[0] === "jupiter-lend" && parts[1] === "earn") {
      const token = earnTokenByJlToken(parts[2])
      if (!token) continue
      out.set(
        key.positionKey,
        await readEarnPosition(w.wallet, token, connection)
      )
    } else if (parts[0] === "streamflow") {
      const entries = await getStakingClient().searchStakeEntries({
        stakePool: parts[1],
        payer: w.wallet,
      } as never)
      let total = 0n
      for (const e of entries) {
        const a = e.account as {
          amount: { toString(): string }
          closedTs: { toString(): string }
        }
        if (a.closedTs.toString() !== "0") continue
        total += BigInt(a.amount.toString())
      }
      out.set(key.positionKey, total)
    }
  }
  return out
}

const heldCache = new Map<string, Promise<Set<string>>>()

/** Mints of every amount-1 token account the wallet holds (both programs). */
function heldMints(
  wallet: string,
  connection: Connection
): Promise<Set<string>> {
  const hit = heldCache.get(wallet)
  if (hit) return hit
  const p = (async () => {
    const { PublicKey } = await import("@solana/web3.js")
    const out = new Set<string>()
    for (const programId of [
      "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
      "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
    ]) {
      const res = await connection.getParsedTokenAccountsByOwner(
        new PublicKey(wallet),
        { programId: new PublicKey(programId) },
        "confirmed"
      )
      for (const acc of res.value) {
        const info = (
          acc.account.data as {
            parsed?: {
              info?: { mint?: string; tokenAmount?: { amount?: string } }
            }
          }
        ).parsed?.info
        if (info?.mint && info.tokenAmount?.amount === "1") out.add(info.mint)
      }
    }
    return out
  })()
  heldCache.set(wallet, p)
  p.finally(() => setTimeout(() => heldCache.delete(wallet), 30_000))
  return p
}

/** Batched across the given wallets; per-wallet results never mix. */
export async function readWalletsLive(
  wallets: readonly WalletKeys[],
  connection: Connection = getServerConnection()
): Promise<Map<string, WalletLive>> {
  const live = new Map<string, Map<string, bigint>>()
  const failed = new Set<string>()
  for (const w of wallets) live.set(w.wallet, new Map())

  // Kamino, batched per market.
  const deps = {
    rpcUrl: serverEnv.SOLANA_RPC_URL,
    meter: getServerMeter(),
    route: getServerRpcRoute(),
  }
  for (const market of KAMINO_MARKET_IDS) {
    const owners = wallets
      .filter((w) => w.keys.some((k) => k.positionKey.startsWith(`${market}:`)))
      .map((w) => w.wallet)
    if (owners.length === 0) continue
    try {
      const batch = await readKaminoObligationsBatch(market, owners, deps)
      for (const owner of owners) {
        const w = wallets.find((x) => x.wallet === owner)!
        const legs = batch.get(owner) ?? []
        for (const key of w.keys) {
          if (!key.positionKey.startsWith(`${market}:`)) continue
          const [, , reserve, side] = key.positionKey.split(":")
          const leg = legs.find((l) => l.reserve === reserve && l.side === side)
          live.get(owner)!.set(key.positionKey, leg?.amountAtomic ?? 0n)
        }
      }
    } catch (err) {
      logWarn("points", `kamino live read failed for ${market}:`, err)
      owners.forEach((o) => failed.add(o))
    }
  }

  // Jupiter vaults, Earn, staking: per wallet, 8 in parallel.
  await mapLimit(wallets, 8, async (w) => {
    if (failed.has(w.wallet)) return
    try {
      const other = await readOtherVenues(w, connection)
      for (const [k, v] of other) live.get(w.wallet)!.set(k, v)
    } catch (err) {
      logWarn("points", `live read failed for ${w.wallet}:`, err)
      failed.add(w.wallet)
    }
  })

  // Prices for every mint in a group that has both sides.
  const needPrice = new Set<string>()
  for (const w of wallets) {
    const groups = new Map<string, Set<string>>()
    for (const k of w.keys) {
      if (k.side === "stake") continue
      const g = groupOf(k.mint)
      groups.set(g, (groups.get(g) ?? new Set()).add(k.side))
    }
    for (const k of w.keys) {
      if (k.side !== "stake" && groups.get(groupOf(k.mint))?.size === 2)
        needPrice.add(k.mint)
    }
  }
  let prices = new Map<string, number | null>()
  try {
    if (needPrice.size > 0) prices = await fetchUsdPrices([...needPrice])
  } catch (err) {
    logWarn("points", "price read failed:", err)
    for (const w of wallets) failed.add(w.wallet)
  }

  const out = new Map<string, WalletLive>()
  for (const w of wallets) {
    if (failed.has(w.wallet)) {
      out.set(w.wallet, { ok: false, reason: "live_read_failed" })
      continue
    }
    const amounts = live.get(w.wallet)!
    const legs: LiveLeg[] = w.keys.map((k) => {
      const liveAtomic = amounts.get(k.positionKey) ?? 0n
      const usd = prices.get(k.mint)
      const decimals = decimalsOf(k.mint)
      const usdMicro =
        usd === null || usd === undefined || decimals === null
          ? null
          : legUsdMicro(liveAtomic, decimals, oraclePriceToScaled(String(usd)))
      return {
        positionKey: k.positionKey,
        side: k.side,
        mint: k.mint,
        liveAtomic,
        usdMicro,
      }
    })
    out.set(w.wallet, { ok: true, legs })
  }
  return out
}
