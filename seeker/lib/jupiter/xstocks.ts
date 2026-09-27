// The curated xStock catalog: the 10 Launch_Tickers Cantle supports at launch.
// Users never supply arbitrary mints; everything goes through this registry.
//
// Every row is Backed Finance issuance, verified against Jupiter's token API
// (`verified` + `xstocks` tags, Token-2022 program), which is what separates
// the real mints from impostor mints sharing these symbols. All are 8 decimals.

export type Protocol = "kamino" | "jupiter"

export const LAUNCH_TICKERS = [
  "TSLAx",
  "SPYx",
  "QQQx",
  "NVDAx",
  "AAPLx",
  "GOOGLx",
  "METAx",
  "MSTRx",
  "HOODx",
  "CRCLx",
] as const

export type LaunchTicker = (typeof LAUNCH_TICKERS)[number]

export type XStockCategory = "stocks" | "indices"

export interface XStock {
  symbol: LaunchTicker
  name: string
  mint: string
  decimals: number
  // The SPL token program the mint lives under. The associated token account
  // is derived from it, so a wrong guess reads as a zero balance. Carried per
  // entry rather than assumed.
  tokenProgram: "token-2022" | "token"
  category: XStockCategory
  // Protocols that list this ticker as collateral. A ticker without "jupiter"
  // gets the "Kamino only" tag (see `isKaminoOnly`).
  protocols: readonly Protocol[]
  // Public path under /public.
  logo: string
}

const BOTH: readonly Protocol[] = ["kamino", "jupiter"]
const KAMINO_ONLY: readonly Protocol[] = ["kamino"]

export const XSTOCKS: readonly XStock[] = [
  {
    symbol: "TSLAx",
    name: "Tesla",
    mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB",
    decimals: 8,
    tokenProgram: "token-2022",
    category: "stocks",
    protocols: BOTH,
    logo: "/logos/tslax.png",
  },
  {
    symbol: "SPYx",
    name: "S&P 500",
    mint: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W",
    decimals: 8,
    tokenProgram: "token-2022",
    category: "indices",
    protocols: BOTH,
    logo: "/logos/spyx.png",
  },
  {
    symbol: "QQQx",
    name: "Nasdaq 100",
    mint: "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ",
    decimals: 8,
    tokenProgram: "token-2022",
    category: "indices",
    protocols: BOTH,
    logo: "/logos/qqqx.png",
  },
  {
    symbol: "NVDAx",
    name: "NVIDIA",
    mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
    decimals: 8,
    tokenProgram: "token-2022",
    category: "stocks",
    protocols: BOTH,
    logo: "/logos/nvdax.png",
  },
  {
    symbol: "AAPLx",
    name: "Apple",
    mint: "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp",
    decimals: 8,
    tokenProgram: "token-2022",
    category: "stocks",
    protocols: KAMINO_ONLY,
    logo: "/logos/aaplx.png",
  },
  {
    symbol: "GOOGLx",
    name: "Alphabet",
    mint: "XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN",
    decimals: 8,
    tokenProgram: "token-2022",
    category: "stocks",
    protocols: KAMINO_ONLY,
    logo: "/logos/googlx.png",
  },
  {
    symbol: "METAx",
    name: "Meta",
    mint: "Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu",
    decimals: 8,
    tokenProgram: "token-2022",
    category: "stocks",
    protocols: KAMINO_ONLY,
    logo: "/logos/metax.png",
  },
  {
    symbol: "MSTRx",
    name: "MicroStrategy",
    mint: "XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ",
    decimals: 8,
    tokenProgram: "token-2022",
    category: "stocks",
    protocols: KAMINO_ONLY,
    logo: "/logos/mstrx.png",
  },
  {
    symbol: "HOODx",
    name: "Robinhood",
    mint: "XsvNBAYkrDRNhA7wPHQfX3ZUXZyZLdnCQDfHZ56bzpg",
    decimals: 8,
    tokenProgram: "token-2022",
    category: "stocks",
    protocols: KAMINO_ONLY,
    logo: "/logos/hoodx.png",
  },
  {
    symbol: "CRCLx",
    name: "Circle",
    mint: "XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1",
    decimals: 8,
    tokenProgram: "token-2022",
    category: "stocks",
    protocols: KAMINO_ONLY,
    logo: "/logos/crclx.png",
  },
] as const

// Display order and labels for grouping the catalog.
export const XSTOCK_CATEGORIES: readonly {
  id: XStockCategory
  label: string
}[] = [
  { id: "stocks", label: "Stocks" },
  { id: "indices", label: "Index funds" },
] as const

// The "Kamino only" tag rule: derived from `protocols`, never a second list.
export function isKaminoOnly(x: Pick<XStock, "protocols">): boolean {
  return !x.protocols.includes("jupiter")
}

export function xstockByMint(mint: string): XStock | undefined {
  return XSTOCKS.find((x) => x.mint === mint)
}

export function xstockBySymbol(symbol: string): XStock | undefined {
  return XSTOCKS.find((x) => x.symbol === symbol)
}
