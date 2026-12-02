// The net rule (design §14.4): settlement compares credited amounts with an
// effective live amount, netting supply and debt inside correlated asset
// groups (stablecoins as one group, SOL and its LSTs as one group, every
// other mint alone) over all of the wallet's legs. Pure.

export type AssetGroupId = "stables" | "sol" | `mint:${string}`

const STABLES = new Set([
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
  "2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH", // USDG
  "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", // PYUSD
  "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA", // USDS
])

const SOL_GROUP = new Set([
  "So11111111111111111111111111111111111111112", // wSOL
  "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", // JITOSOL
  "jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v", // JupSOL
  "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So", // MSOL
  "Dso1bDeDjCQxTrWHqUUi63oBvV7Mdm6WaobLbQ7gnPQ", // dSOL
])

export function groupOf(mint: string): AssetGroupId {
  if (STABLES.has(mint)) return "stables"
  if (SOL_GROUP.has(mint)) return "sol"
  return `mint:${mint}`
}

export interface LiveLeg {
  positionKey: string
  side: "supply" | "debt" | "stake"
  mint: string
  liveAtomic: bigint
  /** USD × 1e6; null when no price was available. */
  usdMicro: bigint | null
}

export class MissingPriceError extends Error {
  constructor(readonly mint: string) {
    super(`missing price for ${mint}`)
    this.name = "MissingPriceError"
  }
}

/** Effective live amount per key. Throws MissingPriceError when a group needs a price it lacks. */
export function effectiveLive(legs: readonly LiveLeg[]): Map<string, bigint> {
  const out = new Map<string, bigint>()
  const groups = new Map<AssetGroupId, LiveLeg[]>()
  for (const leg of legs) {
    if (leg.side === "stake") {
      out.set(
        leg.positionKey,
        (out.get(leg.positionKey) ?? 0n) + leg.liveAtomic
      )
      continue
    }
    const g = groupOf(leg.mint)
    groups.set(g, [...(groups.get(g) ?? []), leg])
  }
  for (const group of groups.values()) {
    const supply = group.filter((l) => l.side === "supply")
    const debt = group.filter((l) => l.side === "debt")
    if (supply.length === 0 || debt.length === 0) {
      for (const l of group) {
        out.set(l.positionKey, (out.get(l.positionKey) ?? 0n) + l.liveAtomic)
      }
      continue
    }
    for (const l of group) {
      if (l.usdMicro === null && l.liveAtomic > 0n)
        throw new MissingPriceError(l.mint)
    }
    const S = supply.reduce((a, l) => a + (l.usdMicro ?? 0n), 0n)
    const D = debt.reduce((a, l) => a + (l.usdMicro ?? 0n), 0n)
    const netS = S > D ? S - D : 0n
    const netD = D > S ? D - S : 0n
    for (const l of supply) {
      const v = S === 0n ? 0n : (l.liveAtomic * netS) / S
      out.set(l.positionKey, (out.get(l.positionKey) ?? 0n) + v)
    }
    for (const l of debt) {
      const v = D === 0n ? 0n : (l.liveAtomic * netD) / D
      out.set(l.positionKey, (out.get(l.positionKey) ?? 0n) + v)
    }
  }
  return out
}
