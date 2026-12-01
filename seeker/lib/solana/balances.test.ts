import { describe, expect, it } from "bun:test"
import { z } from "zod"

import { atomicString, base58Address } from "@/lib/markets/dto"

// The `/api/balances` stock DTO contract. bigint values stay decimal strings;
// unavailable multiplier/share values are explicit nulls, never fake 1x data.
const stockBalanceDtoSchema = z.object({
  variantId: z.string().min(1),
  ticker: z.string().min(1),
  issuer: z.string().min(1),
  multiplier: z.string().nullable(),
  sharesScaled: z.string().regex(/^\d+$/).nullable(),
})

const tokenBalanceDtoSchema = z.object({
  mint: base58Address,
  symbol: z.string(),
  decimals: z.number().int(),
  tokenProgram: z.enum(["token", "token-2022"]),
  amountAtomic: atomicString,
  usd: z.number(),
  stock: stockBalanceDtoSchema.nullable(),
})

describe("balances stock DTO", () => {
  it("accepts real-share fields as nullable decimal strings", () => {
    const parsed = tokenBalanceDtoSchema.parse({
      mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
      symbol: "NVDAx",
      decimals: 8,
      tokenProgram: "token-2022",
      amountAtomic: "100000000",
      usd: 156.2,
      stock: {
        variantId: "xstocks:solana:Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
        ticker: "NVDA",
        issuer: "xstocks",
        multiplier: "1.001701196801074",
        sharesScaled: "1001701196801074000",
      },
    })
    expect(parsed.stock?.multiplier).toBe("1.001701196801074")
  })

  it("accepts null share data and rejects missing stock identity fields", () => {
    const base = {
      mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
      symbol: "NVDAx",
      decimals: 8,
      tokenProgram: "token-2022" as const,
      amountAtomic: "100000000",
      usd: 156.2,
    }
    expect(
      tokenBalanceDtoSchema.safeParse({ ...base, stock: null }).success
    ).toBe(true)
    expect(
      tokenBalanceDtoSchema.safeParse({
        ...base,
        stock: {
          ticker: "NVDA",
          issuer: "xstocks",
          multiplier: null,
          sharesScaled: null,
        },
      }).success
    ).toBe(false)
  })
})
