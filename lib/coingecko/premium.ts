export interface PremiumVariantInput {
  price: number | null
  liquidityUsd: number | null
}

function validPrice(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value >= 0
}

export function premiumBps(
  price: number | null,
  referencePrice: number | null
): number | null {
  if (
    !validPrice(price) ||
    referencePrice === null ||
    !Number.isFinite(referencePrice) ||
    referencePrice <= 0
  ) {
    return null
  }
  return ((price - referencePrice) / referencePrice) * 10_000
}

export function representativePremiumBps(
  variants: readonly PremiumVariantInput[],
  referencePrice: number | null
): number | null {
  let selected: PremiumVariantInput | null = null
  let selectedLiquidity = -Infinity

  for (const variant of variants) {
    if (!validPrice(variant.price)) continue
    const liquidity =
      variant.liquidityUsd !== null && Number.isFinite(variant.liquidityUsd)
        ? variant.liquidityUsd
        : 0
    if (liquidity > selectedLiquidity) {
      selected = variant
      selectedLiquidity = liquidity
    }
  }

  return premiumBps(selected?.price ?? null, referencePrice)
}
