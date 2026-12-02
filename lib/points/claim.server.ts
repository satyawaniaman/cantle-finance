import "server-only"

// The points claim (design §14.1): re-read the tx from chain, classify it,
// price the legs, write them, then settle the wallet. The client supplies
// only the wallet and the signature.
import type { GeoPolicy } from "@/lib/compliance/geo"
import { ApiError } from "@/lib/errors/messages"
import { fetchUsdPrices } from "@/lib/jupiter/api.server"
import { oraclePriceToScaled } from "@/lib/kamino/price"
import {
  classifyTx,
  filterRestrictedLegs,
  type ClassifiedLeg,
} from "@/lib/points/classify"
import {
  ensurePositions,
  ensureWallet,
  insertClaim,
  insertNfts,
  keyRows,
  keyStatement,
  pendingRows,
  swapPointsLast24h,
  txKnown,
  type EntryLeg,
  type Sql,
} from "@/lib/points/db.server"
import {
  applyExit,
  legUsdMicro,
  pendingPoints,
  swapPoints,
  VESTING_SECONDS,
} from "@/lib/points/rules"
import { settleWallet } from "@/lib/points/settle.server"
import { buildVenueAccounts, fetchParsedTx } from "@/lib/points/verify.server"
import { swapTokens } from "@/lib/swap/tokens"

export type ClaimResult =
  | { credited: true; points: string; pending: string }
  | {
      credited: false
      reason: "already_credited" | "no_points" | "xstock_restricted"
    }

const EXIT_KINDS = new Set(["withdraw", "repay", "unstake"])

function sideOf(leg: ClassifiedLeg): "supply" | "debt" | "stake" {
  if (leg.kind === "stake" || leg.kind === "unstake") return "stake"
  if (leg.kind === "borrow" || leg.kind === "repay") return "debt"
  return "supply"
}

export async function processClaim(
  sql: Sql,
  wallet: string,
  signature: string,
  geo: GeoPolicy
): Promise<ClaimResult> {
  if (await txKnown(sql, signature))
    return { credited: false, reason: "already_credited" }

  const tx = await fetchParsedTx(signature)
  if (!tx) throw new ApiError("not_found", 404)
  const venue = await buildVenueAccounts(tx, wallet)
  const result = classifyTx(tx, wallet, venue, Math.floor(Date.now() / 1000))
  if (!result.ok) throw new ApiError(result.reason, 422)

  const legs = filterRestrictedLegs(result.legs, geo, venue.xstockMints)
  const blockTime = new Date((tx.blockTime ?? 0) * 1000).toISOString()
  await ensureWallet(sql, wallet)

  const record = async (reason: "no_points" | "xstock_restricted") => {
    await insertClaim(sql, {
      signature,
      wallet,
      family: result.family,
      legsJson: "[]",
      slot: tx.slot,
      blockTime,
      entries: [],
    })
    return { credited: false as const, reason }
  }
  if (legs.length === 0)
    return record(result.legs.length > 0 ? "xstock_restricted" : "no_points")

  // Price every leg (registered mints only; display-grade USD → 1e15 scale).
  const decimals = new Map(swapTokens().map((t) => [t.mint, t.decimals]))
  const prices = await fetchUsdPrices(legs.map((l) => l.mint))
  const priced = legs.map((l) => {
    const usd = prices.get(l.mint)
    const dec = decimals.get(l.mint)
    const usdMicro =
      usd === null || usd === undefined || dec === undefined
        ? 0n
        : legUsdMicro(l.amountAtomic, dec, oraclePriceToScaled(String(usd)))
    return { leg: l, usdMicro }
  })

  const unlockAt = new Date(
    ((tx.blockTime ?? 0) + Number(VESTING_SECONDS)) * 1000
  ).toISOString()
  const now = new Date().toISOString()
  let swapUsed = await swapPointsLast24h(sql, wallet)
  const entries: EntryLeg[] = []
  for (const { leg, usdMicro } of priced) {
    if (EXIT_KINDS.has(leg.kind)) continue
    if (leg.kind === "swap") {
      const points = swapPoints(usdMicro, swapUsed)
      swapUsed += points
      entries.push({
        positionKey: null,
        kind: "swap",
        status: "settled",
        amountAtomic: leg.amountAtomic,
        points,
        unlockAt: null,
        settledAt: now,
        settledAtomic: leg.amountAtomic,
      })
      continue
    }
    entries.push({
      positionKey: leg.positionKey,
      kind: leg.kind,
      status: "pending",
      amountAtomic: leg.amountAtomic,
      points: pendingPoints(
        leg.kind as "deposit" | "borrow" | "stake",
        usdMicro
      ),
      unlockAt,
      settledAt: null,
      settledAtomic: null,
    })
  }

  await ensurePositions(
    sql,
    wallet,
    legs
      .filter((l) => l.positionKey !== null)
      .map((l) => ({
        positionKey: l.positionKey!,
        side: sideOf(l),
        mint: l.mint,
      }))
  )
  await insertNfts(
    sql,
    legs
      .filter((l) => l.nft && l.positionKey)
      .map((l) => ({
        positionKey: l.positionKey!,
        nftId: l.nft!.nftId,
        positionMint: l.nft!.positionMint,
      }))
  )
  const credited = await insertClaim(sql, {
    signature,
    wallet,
    family: result.family,
    legsJson: JSON.stringify(
      priced.map(({ leg, usdMicro }) => ({
        kind: leg.kind,
        positionKey: leg.positionKey,
        mint: leg.mint,
        amountAtomic: leg.amountAtomic.toString(),
        usdMicro: usdMicro.toString(),
      }))
    ),
    slot: tx.slot,
    blockTime,
    entries,
  })
  if (!credited) return { credited: false, reason: "already_credited" }

  // Exits reduce their key after the insert, one statement per key.
  for (const leg of legs) {
    if (!EXIT_KINDS.has(leg.kind) || !leg.positionKey) continue
    const key = (await keyRows(sql, wallet)).find(
      (k) => k.positionKey === leg.positionKey
    )
    if (!key) continue
    const pending = (await pendingRows(sql, wallet)).filter(
      (p) => p.positionKey === leg.positionKey
    )
    const r = applyExit(
      {
        creditedAtomic: key.creditedAtomic,
        creditedPoints: key.creditedPoints,
      },
      pending,
      leg.amountAtomic
    )
    await keyStatement(sql, {
      wallet,
      positionKey: key.positionKey,
      version: key.version,
      nextAtomic: r.next.creditedAtomic,
      nextPoints: r.next.creditedPoints,
      validated: false,
      updates: r.pendingUpdates.map((u) => ({
        id: u.id,
        status: u.status,
        points: u.points,
        amountAtomic: u.amountAtomic,
        settledAtomic: null,
      })),
      debit: r.debit ? { kind: leg.kind, ...r.debit } : null,
      signature,
    })
  }

  await settleWallet(sql, wallet)
  const settledNow = entries
    .filter((e) => e.status === "settled")
    .reduce((a, e) => a + e.points, 0n)
  const pendingNow = entries
    .filter((e) => e.status === "pending")
    .reduce((a, e) => a + e.points, 0n)
  return {
    credited: true,
    points: settledNow.toString(),
    pending: pendingNow.toString(),
  }
}
