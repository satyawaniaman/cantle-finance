import { describe, expect, it } from "bun:test"

import { associatedTokenAddress, transferCheckedIx } from "@/lib/fees/transfer"
import {
  createAtaIdempotentIx,
  getAssociatedTokenAddress,
} from "@/lib/solana/ata"
import { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@/lib/solana/constants"

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
const OWNER = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM"
// Any valid 32-byte address works as a stand-in treasury owner.
const TREASURY = "5wJeMrUYECGq41fxRESKALVcHnNX26TAWy4W98yULsua"

function ix(
  amountAtomic: bigint,
  decimals = 6,
  tokenProgram = TOKEN_PROGRAM_ID
) {
  return transferCheckedIx({
    tokenProgram,
    source: getAssociatedTokenAddress(OWNER, USDC, tokenProgram),
    mint: USDC,
    destination: getAssociatedTokenAddress(TREASURY, USDC, tokenProgram),
    owner: OWNER,
    amountAtomic,
    decimals,
  })
}

describe("transferCheckedIx", () => {
  it("encodes [12, u64 LE amount, decimals]", () => {
    // 1,500,000 = 0x16E360
    expect([...ix(1_500_000n).data]).toEqual([
      12, 0x60, 0xe3, 0x16, 0, 0, 0, 0, 0, 6,
    ])
    expect([...ix(18_446_744_073_709_551_615n, 9).data]).toEqual([
      12, 255, 255, 255, 255, 255, 255, 255, 255, 9,
    ])
  })

  it("lists [source w, mint r, destination w, owner s] under the token program", () => {
    const t = ix(1_000n)
    expect(t.programAddress).toBe(TOKEN_PROGRAM_ID)
    expect(t.accounts).toEqual([
      {
        address: getAssociatedTokenAddress(OWNER, USDC, TOKEN_PROGRAM_ID),
        signer: false,
        writable: true,
      },
      { address: USDC, signer: false, writable: false },
      {
        address: getAssociatedTokenAddress(TREASURY, USDC, TOKEN_PROGRAM_ID),
        signer: false,
        writable: true,
      },
      { address: OWNER, signer: true, writable: false },
    ])
    expect(ix(1n, 6, TOKEN_2022_PROGRAM_ID).programAddress).toBe(
      TOKEN_2022_PROGRAM_ID
    )
  })

  it("throws RangeError above u64, at zero, and for bad decimals or program", () => {
    expect(() => ix(18_446_744_073_709_551_616n)).toThrow(RangeError)
    expect(() => ix(0n)).toThrow(RangeError)
    expect(() => ix(-1n)).toThrow(RangeError)
    expect(() => ix(1n, 256)).toThrow(RangeError)
    expect(() => ix(1n, 1.5)).toThrow(RangeError)
    expect(() => ix(1n, 6, OWNER)).toThrow(RangeError)
  })
})

describe("associated token addresses", () => {
  it("derives the same ATA from both helpers, per token program", () => {
    const classic = associatedTokenAddress(OWNER, USDC, TOKEN_PROGRAM_ID)
    expect(classic).toBe(
      getAssociatedTokenAddress(OWNER, USDC, TOKEN_PROGRAM_ID)
    )
    expect(classic).not.toBe(
      associatedTokenAddress(OWNER, USDC, TOKEN_2022_PROGRAM_ID)
    )
  })

  it("builds the idempotent create instruction", () => {
    const create = createAtaIdempotentIx({
      payer: OWNER,
      owner: TREASURY,
      mint: USDC,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    expect([...create.data]).toEqual([1])
    expect(create.accounts.map((a) => [a.signer, a.writable])).toEqual([
      [true, true],
      [false, true],
      [false, false],
      [false, false],
      [false, false],
      [false, false],
    ])
    expect(create.accounts[1].address).toBe(
      associatedTokenAddress(TREASURY, USDC, TOKEN_PROGRAM_ID)
    )
  })
})
