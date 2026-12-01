import { xstockByMint } from "@/lib/jupiter/xstocks"
import type { AssetGroup } from "@/lib/markets/types"
import { USDC_DECIMALS, USDC_MINT } from "@/lib/solana/constants"

// Kamino's isolated "xStocks Market". The main Kamino lending market carries no
// xStock reserves; this dedicated market is where TSLAx/SPYx/etc. can be posted
// as collateral to borrow USDC. Verified against the live Kamino API
// (https://api.kamino.finance/kamino-market/{market}/reserves/metrics).
export const KAMINO_XSTOCKS_MARKET =
  "5wJeMrUYECGq41fxRESKALVcHnNX26TAWy4W98yULsua"

// Address lookup table Kamino publishes for this market.
export const KAMINO_XSTOCKS_MARKET_LUT =
  "8ofreL6hKfEet1DnhHVGvCTnSdz4pg85PpbuCUHnEcKm"

const XSTOCK_DECIMALS = 8 // xStocks are 8-decimal Token-2022 mints.

// The single borrow asset: USDC. Users post an xStock as collateral and draw
// USDC against it.
export const KAMINO_USDC_BORROW = {
  symbol: "USDC" as const,
  mint: USDC_MINT,
  reserve: "97zoywd8mPZsGTg8q1wdD2Wgkdrs2tqusp1Qqcxbyj7E",
  decimals: USDC_DECIMALS,
}

export interface KaminoCollateralReserve {
  symbol: string
  collateralMint: string
  // Kamino reserve account for this collateral in the xStocks Market.
  reserve: string
  decimals: number
  // Max borrow LTV (collateral factor) as a decimal (0.55 = 55%). A snapshot
  // for display fallback; refresh from /reserves/metrics rather than trust it
  // for math.
  maxLtvSnapshot: number
  // Liquidation threshold as a whole percent (65 = 65%), read from the
  // on-chain Reserve config. Used before a position exists; a live position
  // uses the obligation's own value.
  liquidationThreshold: number
}

// Every xStock reserve in the market usable as collateral, verified to exist on
// mainnet. cbBTC / USDC / USDG also live in this market but are not xStocks;
// USDG additionally has maxLtv 0 (not usable as collateral).
export const KAMINO_XSTOCK_COLLATERALS: readonly KaminoCollateralReserve[] = [
  {
    symbol: "TSLAx",
    collateralMint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB",
    reserve: "5iTiczqgUegqA3PpoNpotizMbY9n1sRWr3oL6igKvWuf",
    decimals: XSTOCK_DECIMALS,
    maxLtvSnapshot: 0.55,
    liquidationThreshold: 65,
  },
  {
    symbol: "SPYx",
    collateralMint: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W",
    reserve: "UvXjBuC7YZYaGB9Rn1PpBD1GySmjzunXgE8Zev9ua8d",
    decimals: XSTOCK_DECIMALS,
    maxLtvSnapshot: 0.73,
    liquidationThreshold: 75,
  },
  {
    symbol: "QQQx",
    collateralMint: "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ",
    reserve: "2jerdAXR8r2B6z3P7P6VgSiePQX7wqcpbEqdDbm8mgeB",
    decimals: XSTOCK_DECIMALS,
    maxLtvSnapshot: 0.7,
    liquidationThreshold: 72,
  },
  {
    symbol: "NVDAx",
    collateralMint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
    reserve: "7B66Az3tJhAo4bLkX8PzTixQ9ZGyHkkjxfVLhF26sP5q",
    decimals: XSTOCK_DECIMALS,
    maxLtvSnapshot: 0.55,
    liquidationThreshold: 65,
  },
  {
    symbol: "GOOGLx",
    collateralMint: "XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN",
    reserve: "4wg6rEkGgHaEuxMduP46C1xFZ24Lnp5YgdNkZAHxFzsN",
    decimals: XSTOCK_DECIMALS,
    maxLtvSnapshot: 0.6,
    liquidationThreshold: 70,
  },
  {
    symbol: "AAPLx",
    collateralMint: "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp",
    reserve: "CKJbqakbPGyhziowm19LPYz636UszuezfkitmpRtcLSH",
    decimals: XSTOCK_DECIMALS,
    maxLtvSnapshot: 0.4,
    liquidationThreshold: 50,
  },
  {
    symbol: "METAx",
    collateralMint: "Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu",
    reserve: "AJPrye7NZGex2rUZhRwiAPJYxai1Ptb7DNWR3yYjtk3G",
    decimals: XSTOCK_DECIMALS,
    maxLtvSnapshot: 0.35,
    liquidationThreshold: 45,
  },
  {
    symbol: "MSTRx",
    collateralMint: "XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ",
    reserve: "Cwy2WJoswCMyfPtWTrmiaDLXC3phz3qwr1TaT4kaSAyD",
    decimals: XSTOCK_DECIMALS,
    maxLtvSnapshot: 0.3,
    liquidationThreshold: 40,
  },
  {
    symbol: "HOODx",
    collateralMint: "XsvNBAYkrDRNhA7wPHQfX3ZUXZyZLdnCQDfHZ56bzpg",
    reserve: "4UBJu5Xp1aziV9frBQBhc1RnKrgXHAWHYejQytkYr8gq",
    decimals: XSTOCK_DECIMALS,
    maxLtvSnapshot: 0.3,
    liquidationThreshold: 40,
  },
  {
    symbol: "CRCLx",
    collateralMint: "XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1",
    reserve: "57qagnQFuWw1seEqi6Z5JBvkm5xH5svdmq9dtqxG1rYy",
    decimals: XSTOCK_DECIMALS,
    maxLtvSnapshot: 0.3,
    liquidationThreshold: 40,
  },
] as const

export function kaminoCollateralByMint(
  collateralMint: string
): KaminoCollateralReserve | undefined {
  return KAMINO_XSTOCK_COLLATERALS.find(
    (r) => r.collateralMint === collateralMint
  )
}

export function kaminoCollateralBySymbol(
  symbol: string
): KaminoCollateralReserve | undefined {
  return KAMINO_XSTOCK_COLLATERALS.find((r) => r.symbol === symbol)
}

// Reserve addresses the borrow builder is allowed to build transactions for.
// Guards against a caller passing an arbitrary reserve, mirroring the "no
// arbitrary mints" rule for the xStock registry.
export const KAMINO_ALLOWED_RESERVES: ReadonlySet<string> = new Set<string>([
  KAMINO_USDC_BORROW.reserve,
  ...KAMINO_XSTOCK_COLLATERALS.map((r) => r.reserve),
])

// ---------------------------------------------------------------------------
// Kamino Main market (design §9.1). Market and LUT verified live on
// 2026-10-29 from https://api.kamino.finance/v2/kamino-market.

export const KAMINO_MAIN_MARKET = "7u3HeHxYDLhnCoErrtycNokbQYbWGzLs6JSDqGAv5PfF"
export const KAMINO_MAIN_MARKET_LUT =
  "FGMSBiyVE8TvZcdQnZETAAKw28tkQJ2ccZy6pyp95URb"

/**
 * Whether deposit APY adds the reserve-rewards APR on top of
 * `totalSupplyAPY(instant)` (design §9.5). `check:kamino` compares both
 * candidates with the metrics API and fails, naming this constant, when the
 * other candidate is the one that matches.
 */
export const KAMINO_INCLUDE_RESERVE_REWARDS_APY = false

/**
 * One reserve Cantle lists and builds for. Decimals and the token program are
 * read live from the reserve (`check:kamino` reads them too), so the registry
 * carries no snapshot that can drift.
 */
export interface KaminoReserveEntry {
  symbol: string
  name: string
  mint: string
  reserve: string
  group: AssetGroup
  /** Public path under /public, or null (the UI shows a monogram). */
  logo: string | null
}

// Selection rule (design §9.1): max LTV > 0 and supply ≥ $3M, plus the
// canonical stables. The other three USDC reserves of the market and the
// max-LTV-0 reserves are left out on purpose. Legs on unlisted reserves are
// still read and counted in health (§9.5).
export const KAMINO_MAIN_RESERVES: readonly KaminoReserveEntry[] = [
  {
    symbol: "SOL",
    name: "Solana",
    mint: "So11111111111111111111111111111111111111112",
    reserve: "d4A2prbA2whesmvHaL88BH6Ewn5N4bTSU2Ze8P6Bc4Q",
    group: "main",
    logo: "/logos/sol.png",
  },
  {
    symbol: "USDC",
    name: "USD Coin",
    mint: USDC_MINT,
    reserve: "D6q6wuQSrifJKZYpR1M8R4YawnLDtDsMmWM1NbBmgJ59",
    group: "stables",
    logo: "/logos/usdc.png",
  },
  {
    symbol: "USDT",
    name: "Tether USD",
    mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
    reserve: "H3t6qZ1JkguCNTi9uzVKqQ7dvt2cum4XiXWom6Gn5e5S",
    group: "stables",
    logo: "/logos/usdt.png",
  },
  {
    symbol: "USDG",
    name: "Global Dollar",
    mint: "2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH",
    reserve: "ESCkPWKHmgNE7Msf77n9yzqJd5kQVWWGy3o5Mgxhvavp",
    group: "stables",
    logo: "/logos/usdg.png",
  },
  {
    symbol: "PYUSD",
    name: "PayPal USD",
    mint: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo",
    reserve: "2gc9Dm1eB6UgVYFBUN9bWks6Kes9PbWSaPaa9DqyvEiN",
    group: "stables",
    logo: "/logos/pyusd.png",
  },
  {
    symbol: "USDS",
    name: "USDS",
    mint: "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA",
    reserve: "BHUi32TrEsfN2U821G4FprKrR4hTeK4LCWtA3BFetuqA",
    group: "stables",
    logo: "/logos/usds.png",
  },
  {
    symbol: "cbBTC",
    name: "Coinbase Wrapped BTC",
    mint: "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij",
    reserve: "37Jk2zkz23vkAYBT66HM2gaqJuNg2nYLsCreQAVt5MWK",
    group: "main",
    logo: "/logos/cbbtc.png",
  },
  {
    symbol: "ETH",
    name: "Ether (Portal)",
    mint: "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs",
    reserve: "febGYTnFX4GbSGoFHFeJXUHgNaK53fB23uDins9Jp1E",
    group: "main",
    logo: "/logos/eth.png",
  },
  {
    symbol: "JITOSOL",
    name: "Jito Staked SOL",
    mint: "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn",
    reserve: "EVbyPKrHG6WBfm4dLxLMJpUDY43cCAcHSpV3KYjKsktW",
    group: "lsts",
    logo: "/logos/jitosol.png",
  },
  {
    symbol: "JupSOL",
    name: "Jupiter Staked SOL",
    mint: "jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v",
    reserve: "DGQZWCY17gGtBUgdaFs1VreJWsodkjFxndPsskwFKGpp",
    group: "lsts",
    logo: "/logos/jupsol.png",
  },
  {
    symbol: "MSOL",
    name: "Marinade Staked SOL",
    mint: "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So",
    reserve: "FBSyPnxtHKLBZ4UeeUyAnbtFuAmTHLtso9YtsqRDRWpM",
    group: "lsts",
    logo: "/logos/msol.png",
  },
  {
    symbol: "dSOL",
    name: "Drift Staked SOL",
    mint: "Dso1bDeDjCQxTrWHqUUi63oBvV7Mdm6WaobLbQ7gnPQ",
    reserve: "StGKGcLQoTsWzQ1tFY2bWqrdiuBhqdFE4niiAutQxQB",
    group: "lsts",
    // The token API's icon is an SVG that did not convert cleanly to PNG
    // (2026-10-30), so the UI shows the monogram.
    logo: null,
  },
] as const

/** The xStocks market's registry in the shared entry shape: USDC, then the 10 xStocks. */
export const KAMINO_XSTOCKS_RESERVES: readonly KaminoReserveEntry[] = [
  {
    symbol: KAMINO_USDC_BORROW.symbol,
    name: "USD Coin",
    mint: KAMINO_USDC_BORROW.mint,
    reserve: KAMINO_USDC_BORROW.reserve,
    group: "stables",
    logo: "/logos/usdc.png",
  },
  ...KAMINO_XSTOCK_COLLATERALS.map((r): KaminoReserveEntry => {
    const x = xstockByMint(r.collateralMint)
    return {
      symbol: r.symbol,
      name: x?.name ?? r.symbol,
      mint: r.collateralMint,
      reserve: r.reserve,
      group: "xstocks",
      logo: x?.logo ?? null,
    }
  }),
]

export type KaminoMarketKey = "kamino-xstocks" | "kamino-main"

export interface KaminoMarketConfig {
  address: string
  lut: string
  label: string
  reserves: readonly KaminoReserveEntry[]
}

export const KAMINO_MARKETS: Record<KaminoMarketKey, KaminoMarketConfig> = {
  "kamino-xstocks": {
    address: KAMINO_XSTOCKS_MARKET,
    lut: KAMINO_XSTOCKS_MARKET_LUT,
    label: "Kamino xStocks",
    reserves: KAMINO_XSTOCKS_RESERVES,
  },
  "kamino-main": {
    address: KAMINO_MAIN_MARKET,
    lut: KAMINO_MAIN_MARKET_LUT,
    label: "Kamino Main",
    reserves: KAMINO_MAIN_RESERVES,
  },
}

/** The registry entry for `reserve` in `market`, or undefined when Cantle does not list it. */
export function kaminoReserveEntry(
  market: KaminoMarketKey,
  reserve: string
): KaminoReserveEntry | undefined {
  return KAMINO_MARKETS[market].reserves.find((r) => r.reserve === reserve)
}
