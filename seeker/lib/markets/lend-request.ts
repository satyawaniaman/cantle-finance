// Lend build request helpers (design §7.3, §8): which registered asset a leg
// names, and whether the request touches an xStock. Pure; computed from the
// registries, never from a client flag.
import { vaultById, type XStockBorrowVault } from "@/lib/jupiter/borrow"
import {
  earnTokenByJlToken,
  type JupiterEarnToken,
} from "@/lib/jupiter/earn-tokens"
import { xstockByMint } from "@/lib/jupiter/xstocks"
import {
  kaminoReserveEntry,
  type KaminoMarketKey,
  type KaminoReserveEntry,
} from "@/lib/kamino/reserves"
import { parseAssetId } from "@/lib/markets/ids"
import type { BuildRequest, LendAction, MarketId } from "@/lib/markets/types"

export type LegAsset =
  | { kind: "kamino"; market: KaminoMarketKey; entry: KaminoReserveEntry }
  | { kind: "vault"; vault: XStockBorrowVault }
  | { kind: "earn"; token: JupiterEarnToken }

/**
 * The registered asset `assetId` names inside `marketId`, or null (unknown,
 * unregistered, or the wrong market). An unregistered leg of the user's own
 * obligation is null too: it is read-only (§11.4).
 */
export function registeredLegAsset(
  marketId: MarketId,
  id: string
): LegAsset | null {
  const parsed = parseAssetId(id)
  if (!parsed || parsed.marketId !== marketId) return null
  if (marketId === "kamino-xstocks" || marketId === "kamino-main") {
    const entry = kaminoReserveEntry(marketId, parsed.ref)
    return entry ? { kind: "kamino", market: marketId, entry } : null
  }
  if (/^\d{1,3}$/.test(parsed.ref)) {
    const vault = vaultById(Number(parsed.ref))
    return vault ? { kind: "vault", vault } : null
  }
  const token = earnTokenByJlToken(parsed.ref)
  return token ? { kind: "earn", token } : null
}

/** Earn takes deposit and withdraw only; vault and Kamino legs take all four. */
export function actionAllowed(asset: LegAsset, action: LendAction): boolean {
  return asset.kind !== "earn" || action === "deposit" || action === "withdraw"
}

function legTouchesXStock(asset: LegAsset): boolean {
  if (asset.kind === "kamino") {
    return asset.market === "kamino-xstocks" || !!xstockByMint(asset.entry.mint)
  }
  if (asset.kind === "vault") return !!xstockByMint(asset.vault.collateralMint)
  return false
}

/**
 * Every leg resolved, or null when any leg is unregistered, not allowed for
 * its asset, or a pair spans two vaults / two Earn tokens.
 */
export function resolveRequestAssets(req: BuildRequest): LegAsset[] | null {
  const legs = [req.primary, ...(req.secondary ? [req.secondary] : [])]
  const assets: LegAsset[] = []
  for (const leg of legs) {
    const asset = registeredLegAsset(req.marketId, leg.assetId)
    if (!asset || !actionAllowed(asset, leg.action)) return null
    assets.push(asset)
  }
  if (assets.length === 2) {
    const [a, b] = assets
    if (a.kind !== b.kind) return null
    if (a.kind === "earn") return null
    if (a.kind === "vault" && b.kind === "vault") {
      if (a.vault.vaultId !== b.vault.vaultId) return null
    }
  }
  return assets
}

/** `touchesXStock` for the guard (§8): the xStocks market or an xStock vault. */
export function touchesXStock(
  marketId: MarketId,
  assets: readonly LegAsset[]
): boolean {
  return marketId === "kamino-xstocks" || assets.some(legTouchesXStock)
}
