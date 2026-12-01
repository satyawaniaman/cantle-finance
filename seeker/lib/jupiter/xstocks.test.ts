import { describe, expect, it } from "bun:test"

import { LAUNCH_TICKERS, XSTOCKS, xstockByMint } from "@/lib/jupiter/xstocks"
import { variantByMint } from "@/lib/stocks/registry"

const EXPECTED_MINTS = [
  "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB",
  "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W",
  "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ",
  "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
  "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp",
  "XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN",
  "Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu",
  "XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ",
  "XsvNBAYkrDRNhA7wPHQfX3ZUXZyZLdnCQDfHZ56bzpg",
  "XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1",
]

describe("registry-derived XSTOCKS compatibility view", () => {
  it("keeps the same 10 launch mints in launch order", () => {
    expect(XSTOCKS.map((x) => x.mint)).toEqual(EXPECTED_MINTS)
    expect(XSTOCKS.map((x) => x.symbol)).toEqual([...LAUNCH_TICKERS])
  })

  it("derives mint metadata and lending venues from the stock registry", () => {
    for (const row of XSTOCKS) {
      const variant = variantByMint(row.mint)
      expect(variant?.issuer).toBe("xstocks")
      expect(variant?.decimals).toBe(row.decimals)
      expect(variant?.tokenProgram).toBe(row.tokenProgram)
      expect([...(variant?.lending ?? [])]).toEqual([...row.protocols])
    }
    expect(xstockByMint(EXPECTED_MINTS[0])?.symbol).toBe("TSLAx")
  })
})
