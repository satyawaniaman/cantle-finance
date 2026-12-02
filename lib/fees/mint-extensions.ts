// Token-2022 checks for the Cantle fee transfer (design §12.2). Pure.
//
// The hand-built transferChecked passes only the four base accounts, so it is
// only safe for mints where a plain transfer moves exactly the amount shown.
// Any parse error disables the fee: a skipped fee costs little, a failed
// borrow costs the whole action.

export type FeeBlocker =
  "transfer_hook" | "transfer_fee" | "paused" | "non_transferable" | "malformed"

// Layout: base mint 82 bytes, padded to 165 (the token account size);
// byte 165 is the account type (1 = mint); TLV entries start at 166 as
// `u16 type, u16 length, value`, little-endian.
const BASE_MINT_LEN = 82
const ACCOUNT_TYPE_OFFSET = 165
const TLV_START = 166
const ACCOUNT_TYPE_MINT = 1

// @solana/spl-token ExtensionType numbers (checked in the installed package).
const EXT_UNINITIALIZED = 0
const EXT_TRANSFER_FEE_CONFIG = 1
const EXT_NON_TRANSFERABLE = 9
const EXT_TRANSFER_HOOK = 14
const EXT_PAUSABLE_CONFIG = 26

// TransferFeeConfig value: two authorities (64), withheldAmount u64 (8),
// then older and newer TransferFee { epoch u64, maximumFee u64, bps u16 }.
const TRANSFER_FEE_CONFIG_LEN = 108
const OLDER_FEE_OFFSET = 72
const NEWER_FEE_OFFSET = 90

function allZero(bytes: Uint8Array): boolean {
  for (const b of bytes) if (b !== 0) return false
  return true
}

/** Parses the TLV area of a Token-2022 mint account. [] = safe to charge. */
export function mintFeeBlockers(
  data: Uint8Array,
  currentEpoch: bigint
): FeeBlocker[] {
  // A Token-2022 mint without extensions is exactly the base layout.
  if (data.length === BASE_MINT_LEN) return []
  if (data.length < TLV_START) return ["malformed"]
  if (data[ACCOUNT_TYPE_OFFSET] !== ACCOUNT_TYPE_MINT) return ["malformed"]

  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const blockers = new Set<FeeBlocker>()
  let offset = TLV_START

  while (offset + 4 <= data.length) {
    const type = view.getUint16(offset, true)
    const length = view.getUint16(offset + 2, true)
    // Zero-filled tail: no more entries.
    if (type === EXT_UNINITIALIZED && length === 0) break
    const start = offset + 4
    const end = start + length
    if (end > data.length) return ["malformed"]
    const value = data.subarray(start, end)
    const values = new DataView(value.buffer, value.byteOffset, value.length)

    switch (type) {
      case EXT_TRANSFER_HOOK:
        // { authority: 32, programId: 32 }
        if (length < 64) return ["malformed"]
        if (!allZero(value.subarray(32, 64))) blockers.add("transfer_hook")
        break
      case EXT_TRANSFER_FEE_CONFIG: {
        if (length < TRANSFER_FEE_CONFIG_LEN) return ["malformed"]
        const newerEpoch = values.getBigUint64(NEWER_FEE_OFFSET, true)
        const active =
          currentEpoch >= newerEpoch ? NEWER_FEE_OFFSET : OLDER_FEE_OFFSET
        const bps = values.getUint16(active + 16, true)
        if (bps > 0) blockers.add("transfer_fee")
        break
      }
      case EXT_PAUSABLE_CONFIG:
        // { authority: 32, paused: bool }
        if (length < 33) return ["malformed"]
        if (value[32] !== 0) blockers.add("paused")
        break
      case EXT_NON_TRANSFERABLE:
        blockers.add("non_transferable")
        break
      default:
        // PermanentDelegate, ScaledUiAmountConfig, MetadataPointer, … do not
        // change what a plain transfer moves.
        break
    }
    offset = end
  }

  return [...blockers]
}

// SPL token account: mint 32, owner 32, amount 8, delegate option 36,
// then the `state` byte at 108 (0 uninitialized, 1 initialized, 2 frozen).
const TOKEN_ACCOUNT_STATE_OFFSET = 108
const TOKEN_ACCOUNT_STATE_FROZEN = 2

/** True when a token account's state byte reads frozen (or it is too short to read). */
export function isTokenAccountFrozen(data: Uint8Array): boolean {
  if (data.length <= TOKEN_ACCOUNT_STATE_OFFSET) return true
  return data[TOKEN_ACCOUNT_STATE_OFFSET] === TOKEN_ACCOUNT_STATE_FROZEN
}
