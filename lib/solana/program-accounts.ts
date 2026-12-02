import {
  Connection,
  type GetProgramAccountsConfig,
  type GetProgramAccountsResponse,
  type PublicKey,
} from "@solana/web3.js"

// getProgramAccounts against an RPC that may refuse to serve it.
//
// Cantle's primary RPC is Helius, which serves getProgramAccounts, so the
// fallback URL is normally unset and this is a straight pass-through. It exists
// for a primary on a plan that prices GPA above its per-second compute ceiling
// (seen on Alchemy: a 429 "exceeded its compute units per second capacity" in
// 60-80ms whatever the filters). The caller passes
// `clientEnv.NEXT_PUBLIC_SOLANA_RPC_FALLBACK_URL` or nothing.
//
// Why it matters: findExistingNftId scans with this per Jupiter Lend vault. A
// blocked scan does not surface an error upstream; it just fails to find the
// position NFT the user already owns and lets them open (and pay rent for) a
// second one.
//
// With a fallback set, the primary is asked once per session (per primary
// endpoint) whether it serves the method. That question is a separate probe
// rather than "try the real call and fall back on failure": web3.js's
// Connection retries a 429 itself, backing off 500ms, 1s, 2s and 4s, so a
// refused scan costs ~8.7 seconds instead of the ~70ms the endpoint takes to
// say no. Probing with a plain fetch that does no retrying keeps it at one
// cheap request, and every real scan then goes straight to an endpoint that
// serves it.

// One Connection per fallback URL for the session: a fresh Connection per call
// pays a handshake it does not need.
const fallbacks = new Map<string, Connection>()

function fallbackConnection(url: string | null | undefined): Connection | null {
  if (!url) return null
  let conn = fallbacks.get(url)
  if (!conn) {
    conn = new Connection(url, "confirmed")
    fallbacks.set(url, conn)
  }
  return conn
}

const PROBE_TIMEOUT_MS = 2500

// The cheapest possible getProgramAccounts. SPL Memo is a program with almost
// no accounts to begin with, the dataSize filter matches none of them, and
// dataSlice asks for zero bytes of whatever it did match. An endpoint that
// serves the method answers this in tens of milliseconds with an empty array;
// one that prices the method above its per-second ceiling refuses it just as
// fast, because that refusal is about the method's base cost and not about how
// much this particular call would return.
const PROBE_BODY = JSON.stringify({
  jsonrpc: "2.0",
  id: "gpa-probe",
  method: "getProgramAccounts",
  params: [
    "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",
    {
      encoding: "base64",
      dataSlice: { offset: 0, length: 0 },
      filters: [{ dataSize: 1 }],
    },
  ],
})

// Held as promises, not booleans, so vault scans that start together wait on
// one answer instead of each sending its own probe.
const primaryServesGpa = new Map<string, Promise<boolean>>()

async function probe(endpoint: string): Promise<boolean> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS)
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: PROBE_BODY,
      signal: controller.signal,
    })
    if (!res.ok) return false
    const payload = (await res.json()) as { result?: unknown; error?: unknown }
    // A refusal arrives as a JSON-RPC error inside a 200 as readily as a 429.
    return !payload.error && Array.isArray(payload.result)
  } catch {
    // A timeout or a network failure resolves to the fallback, which is the
    // endpoint we already know serves this.
    return false
  } finally {
    clearTimeout(timer)
  }
}

export async function getProgramAccountsWithFallback(
  primary: Connection,
  programId: PublicKey,
  config: GetProgramAccountsConfig,
  fallbackUrl?: string | null
): Promise<GetProgramAccountsResponse> {
  const secondary = fallbackConnection(fallbackUrl)
  // Nothing to fall back to. Behave exactly as the bare call would, errors
  // included, rather than swallowing them into an empty result: an empty scan
  // reads as "no position" everywhere upstream.
  if (!secondary) return primary.getProgramAccounts(programId, config)

  const endpoint = primary.rpcEndpoint
  let serves = primaryServesGpa.get(endpoint)
  if (!serves) {
    serves = probe(endpoint)
    primaryServesGpa.set(endpoint, serves)
  }

  if (await serves) {
    try {
      return await primary.getProgramAccounts(programId, config)
    } catch {
      // The probe said it serves the method, so this is a transient failure
      // rather than the plan's ceiling. Still worth answering from the other
      // endpoint rather than failing the scan.
    }
  }
  return secondary.getProgramAccounts(programId, config)
}
