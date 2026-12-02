import { describe, expect, it } from "bun:test"

import {
  buildFeeConfig,
  EMPTY_FEE_SNAPSHOT,
  type FeeSnapshot,
} from "@/lib/fees/config"
import {
  isTokenAccountFrozen,
  mintFeeBlockers,
} from "@/lib/fees/mint-extensions"
import { getAssociatedTokenAddress } from "@/lib/solana/ata"
import { TOKEN_2022_PROGRAM_ID } from "@/lib/solana/constants"

// Token-2022 mint layout: base mint 82 bytes padded to 165, account type at
// 165 (1 = mint), TLV entries from 166 as u16 type, u16 length, value.
function mintWith(
  ...entries: { type: number; value: Uint8Array }[]
): Uint8Array {
  const tlvLen = entries.reduce((n, e) => n + 4 + e.value.length, 0)
  const data = new Uint8Array(166 + tlvLen)
  data[165] = 1
  const view = new DataView(data.buffer)
  let offset = 166
  for (const e of entries) {
    view.setUint16(offset, e.type, true)
    view.setUint16(offset + 2, e.value.length, true)
    data.set(e.value, offset + 4)
    offset += 4 + e.value.length
  }
  return data
}

function transferHook(programIdByte: number) {
  const value = new Uint8Array(64)
  value.fill(7, 0, 32) // authority
  value.fill(programIdByte, 32, 64)
  return { type: 14, value }
}

function transferFee(args: {
  olderBps: number
  newerBps: number
  newerEpoch: bigint
}) {
  const value = new Uint8Array(108)
  const view = new DataView(value.buffer)
  view.setBigUint64(64, 123n, true) // withheldAmount
  view.setBigUint64(72, 0n, true) // older.epoch
  view.setBigUint64(80, 1_000_000n, true) // older.maximumFee
  view.setUint16(88, args.olderBps, true)
  view.setBigUint64(90, args.newerEpoch, true)
  view.setBigUint64(98, 1_000_000n, true)
  view.setUint16(106, args.newerBps, true)
  return { type: 1, value }
}

function pausable(paused: boolean) {
  const value = new Uint8Array(33)
  value[32] = paused ? 1 : 0
  return { type: 26, value }
}

const nonTransferable = { type: 9, value: new Uint8Array(0) }
// MetadataPointer: harmless for a plain transfer.
const metadataPointer = { type: 18, value: new Uint8Array(64) }

describe("mintFeeBlockers", () => {
  it("returns [] for a plain Token-2022 mint (no TLV)", () => {
    expect(mintFeeBlockers(new Uint8Array(82), 500n)).toEqual([])
    expect(mintFeeBlockers(mintWith(), 500n)).toEqual([])
  })

  it("ignores extensions that do not change a plain transfer", () => {
    expect(mintFeeBlockers(mintWith(metadataPointer), 500n)).toEqual([])
  })

  it("blocks a transfer hook only when its program id is set", () => {
    expect(mintFeeBlockers(mintWith(transferHook(0)), 500n)).toEqual([])
    expect(mintFeeBlockers(mintWith(transferHook(9)), 500n)).toEqual([
      "transfer_hook",
    ])
  })

  it("reads the active transfer fee by epoch", () => {
    expect(
      mintFeeBlockers(
        mintWith(transferFee({ olderBps: 0, newerBps: 0, newerEpoch: 400n })),
        500n
      )
    ).toEqual([])
    const scheduled = mintWith(
      transferFee({ olderBps: 0, newerBps: 25, newerEpoch: 600n })
    )
    // Before the newer epoch the older (0 bps) fee is active.
    expect(mintFeeBlockers(scheduled, 599n)).toEqual([])
    // From the newer epoch on, 25 bps is active.
    expect(mintFeeBlockers(scheduled, 600n)).toEqual(["transfer_fee"])
    expect(mintFeeBlockers(scheduled, 700n)).toEqual(["transfer_fee"])
  })

  it("blocks a paused mint and not an unpaused one", () => {
    expect(mintFeeBlockers(mintWith(pausable(false)), 1n)).toEqual([])
    expect(mintFeeBlockers(mintWith(pausable(true)), 1n)).toEqual(["paused"])
  })

  it("blocks a non-transferable mint", () => {
    expect(mintFeeBlockers(mintWith(nonTransferable), 1n)).toEqual([
      "non_transferable",
    ])
  })

  it("reports every blocker once", () => {
    expect(
      mintFeeBlockers(
        mintWith(
          metadataPointer,
          transferHook(1),
          pausable(true),
          transferHook(2)
        ),
        1n
      ).sort()
    ).toEqual(["paused", "transfer_hook"])
  })

  it("is malformed when a TLV length runs past the buffer", () => {
    const data = mintWith(pausable(false))
    new DataView(data.buffer).setUint16(168, 200, true)
    expect(mintFeeBlockers(data, 1n)).toEqual(["malformed"])
  })

  it("is malformed for a wrong account type, a short buffer, or a short value", () => {
    const wrongType = mintWith()
    wrongType[165] = 2
    expect(mintFeeBlockers(wrongType, 1n)).toEqual(["malformed"])
    expect(mintFeeBlockers(new Uint8Array(120), 1n)).toEqual(["malformed"])
    expect(
      mintFeeBlockers(mintWith({ type: 14, value: new Uint8Array(10) }), 1n)
    ).toEqual(["malformed"])
    expect(
      mintFeeBlockers(mintWith({ type: 1, value: new Uint8Array(50) }), 1n)
    ).toEqual(["malformed"])
  })

  it("stops at a zero-filled tail", () => {
    const data = new Uint8Array(166 + 4 + 33 + 16)
    data.set(mintWith(pausable(true)))
    expect(mintFeeBlockers(data, 1n)).toEqual(["paused"])
  })
})

describe("isTokenAccountFrozen", () => {
  it("reads the state byte at offset 108", () => {
    const account = new Uint8Array(165)
    account[108] = 1
    expect(isTokenAccountFrozen(account)).toBe(false)
    account[108] = 2
    expect(isTokenAccountFrozen(account)).toBe(true)
    expect(isTokenAccountFrozen(new Uint8Array(50))).toBe(true)
  })
})

// The pure half of getFeeConfig, with an injected snapshot.
const TREASURY = "5wJeMrUYECGq41fxRESKALVcHnNX26TAWy4W98yULsua"
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
const TOKEN = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
const PYUSD = "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo"

function snapshot(
  atas: Record<string, { exists: boolean; frozen: boolean }>,
  mints: Record<string, Uint8Array> = {}
): FeeSnapshot {
  return {
    atas: new Map(Object.entries(atas)),
    mints: new Map(Object.entries(mints)),
    currentEpoch: 700n,
  }
}

describe("buildFeeConfig", () => {
  const usdcAta = getAssociatedTokenAddress(TREASURY, USDC, TOKEN)
  const pyusdAta = getAssociatedTokenAddress(
    TREASURY,
    PYUSD,
    TOKEN_2022_PROGRAM_ID
  )

  it("disables every fee and every mint when the treasury is unset", () => {
    const config = buildFeeConfig({
      treasury: null,
      borrowFeeBps: 10,
      swapFeeBps: 20,
      snapshot: snapshot({ [usdcAta]: { exists: true, frozen: false } }),
    })
    expect(config.treasury).toBeNull()
    expect(config.borrowFeeBps).toBe(0)
    expect(config.swapFeeBps).toBe(0)
    expect(config.feeAtaFor(USDC, TOKEN)).toBeNull()
    expect(config.feeAtaFor(PYUSD, TOKEN_2022_PROGRAM_ID)).toBeNull()
  })

  it("returns the treasury ATA when it exists and is not frozen", () => {
    const config = buildFeeConfig({
      treasury: TREASURY,
      borrowFeeBps: 10,
      swapFeeBps: 20,
      snapshot: snapshot({ [usdcAta]: { exists: true, frozen: false } }),
    })
    expect(config.borrowFeeBps).toBe(10)
    expect(config.feeAtaFor(USDC, TOKEN)).toBe(usdcAta)
  })

  it("disables the fee for a missing or frozen treasury ATA", () => {
    const reasons: string[] = []
    const onDisabled = (_m: string, r: string) => reasons.push(r)
    expect(
      buildFeeConfig({
        treasury: TREASURY,
        borrowFeeBps: 10,
        swapFeeBps: 20,
        snapshot: EMPTY_FEE_SNAPSHOT,
        onDisabled,
      }).feeAtaFor(USDC, TOKEN)
    ).toBeNull()
    expect(
      buildFeeConfig({
        treasury: TREASURY,
        borrowFeeBps: 10,
        swapFeeBps: 20,
        snapshot: snapshot({ [usdcAta]: { exists: true, frozen: true } }),
        onDisabled,
      }).feeAtaFor(USDC, TOKEN)
    ).toBeNull()
    expect(reasons).toEqual(["ata_missing", "ata_frozen"])
  })

  it("checks Token-2022 mint extensions and fails safe without mint data", () => {
    const reasons: string[] = []
    const base = {
      treasury: TREASURY,
      borrowFeeBps: 10,
      swapFeeBps: 20,
      onDisabled: (_m: string, r: string) => reasons.push(r),
    }
    const ata = { [pyusdAta]: { exists: true, frozen: false } }
    expect(
      buildFeeConfig({
        ...base,
        snapshot: snapshot(ata, { [PYUSD]: mintWith(metadataPointer) }),
      }).feeAtaFor(PYUSD, TOKEN_2022_PROGRAM_ID)
    ).toBe(pyusdAta)
    expect(
      buildFeeConfig({
        ...base,
        snapshot: snapshot(ata, { [PYUSD]: mintWith(transferHook(3)) }),
      }).feeAtaFor(PYUSD, TOKEN_2022_PROGRAM_ID)
    ).toBeNull()
    expect(
      buildFeeConfig({ ...base, snapshot: snapshot(ata) }).feeAtaFor(
        PYUSD,
        TOKEN_2022_PROGRAM_ID
      )
    ).toBeNull()
    expect(reasons).toEqual(["transfer_hook", "mint_unknown"])
  })
})
