import "server-only"

// Binds a managed Swap V2 order to the owner and mint pair that passed
// compliance at build time. `/execute` cannot trust client-supplied owner or
// mint fields on their own: the signed transaction is valid regardless of
// those JSON fields. This HMAC makes the execution metadata tamper-evident
// without database state, which matters across serverless instances.
import { createHmac, timingSafeEqual } from "node:crypto"

import { serverEnv } from "@/lib/env/server"

function secret(): string {
  // Swap V2 is unusable without the server Jupiter key in production; using it
  // here avoids introducing another env var. The value is never exposed.
  const value = serverEnv.JUPITER_API_KEY ?? serverEnv.PRIVY_APP_SECRET
  if (!value) throw new Error("managed execution proof secret is unavailable")
  return value
}

export interface ManagedOrderBinding {
  requestId: string
  owner: string
  inputMint: string
  outputMint: string
}

function payload(binding: ManagedOrderBinding): string {
  return [
    binding.requestId,
    binding.owner,
    binding.inputMint,
    binding.outputMint,
  ].join("|")
}

export function createManagedOrderProof(binding: ManagedOrderBinding): string {
  return createHmac("sha256", secret())
    .update(payload(binding))
    .digest("base64url")
}

export function verifyManagedOrderProof(
  binding: ManagedOrderBinding,
  proof: string
): boolean {
  const expected = Buffer.from(createManagedOrderProof(binding), "utf8")
  const actual = Buffer.from(proof, "utf8")
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}
