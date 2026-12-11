import "server-only"

// Reads the two chain facts `/api/tx/status` needs. Pure verdict logic and
// response shaping stay in lib/mobile/status.ts so they are directly tested.
import { ApiError } from "@/lib/errors/messages"
import { logWarn } from "@/lib/errors/redact"
import {
  deriveMobileTxStatus,
  type MobileTxStatusResult,
  type SignatureStatusLike,
} from "@/lib/mobile/status"
import { getServerConnection } from "@/lib/solana/connection.server"

export interface MobileTxStatusRead {
  signatureStatus: SignatureStatusLike | null
  blockHeight: number
  result: MobileTxStatusResult
}

export async function readMobileTxStatus(
  signature: string,
  lastValidBlockHeight: number
): Promise<MobileTxStatusRead> {
  try {
    const connection = getServerConnection()
    const [statuses, blockHeight] = await Promise.all([
      connection.getSignatureStatuses([signature], {
        searchTransactionHistory: false,
      }),
      connection.getBlockHeight("confirmed"),
    ])
    const signatureStatus =
      (statuses.value[0] as SignatureStatusLike | null | undefined) ?? null
    return {
      signatureStatus,
      blockHeight,
      result: deriveMobileTxStatus({
        status: signatureStatus,
        blockHeight,
        lastValidBlockHeight,
      }),
    }
  } catch (err) {
    logWarn("mobile/tx-status", "status read failed:", err)
    throw new ApiError("rpc_unavailable", 503)
  }
}
