import "server-only"

// Referral binding (design §14.6): the referee signs a fixed message with
// its wallet; the server verifies the ed25519 signature, the freshness of
// the issued time, the code, and that the wallet has no referrer and no
// activity yet.
import { createPublicKey, verify } from "node:crypto"

import bs58 from "bs58"

import { ApiError } from "@/lib/errors/messages"
import {
  bindReferrer,
  hasActivity,
  walletByCode,
  walletRow,
  type Sql,
} from "@/lib/points/db.server"
import { issuedAtFresh, referralMessage } from "@/lib/points/referral"

function base64url(bytes: Uint8Array): string {
  return Buffer.from(bytes)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")
}

/** ed25519 over the UTF-8 message with the wallet's public key. */
export function verifyWalletSignature(
  wallet: string,
  message: string,
  signatureBase64: string
): boolean {
  try {
    const pub = bs58.decode(wallet)
    const sig = Buffer.from(signatureBase64, "base64")
    if (pub.length !== 32 || sig.length !== 64) return false
    const key = createPublicKey({
      key: { kty: "OKP", crv: "Ed25519", x: base64url(pub) },
      format: "jwk",
    })
    return verify(null, Buffer.from(message, "utf8"), key, sig)
  } catch {
    return false
  }
}

export async function bindReferral(
  sql: Sql,
  args: { wallet: string; code: string; issuedAt: string; signature: string }
): Promise<{ bound: true; referrer: string }> {
  const message = referralMessage(args.wallet, args.code, args.issuedAt)
  if (
    !issuedAtFresh(args.issuedAt, Date.now()) ||
    !verifyWalletSignature(args.wallet, message, args.signature)
  )
    throw new ApiError("bad_signature", 400)
  const referrer = await walletByCode(sql, args.code)
  if (!referrer) throw new ApiError("unknown_code", 404)
  if (referrer === args.wallet) throw new ApiError("not_eligible", 409)
  const existing = await walletRow(sql, args.wallet)
  if (existing?.referredBy) throw new ApiError("already_bound", 409)
  if (await hasActivity(sql, args.wallet))
    throw new ApiError("not_eligible", 409)
  if (!(await bindReferrer(sql, args.wallet, referrer)))
    throw new ApiError("already_bound", 409)
  return { bound: true, referrer }
}
