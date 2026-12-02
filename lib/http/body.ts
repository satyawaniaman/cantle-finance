// JSON request bodies for the API routes (design §7.1). Pure.
import { ApiError } from "@/lib/errors/messages"

/** Largest accepted request body. */
export const MAX_BODY_BYTES = 8192

/**
 * Reads and parses a JSON body. Throws `ApiError`:
 * - 413 `payload_too_large` when `content-length` or the bytes read exceed
 *   `maxBytes` (the header can be absent or wrong, so both are checked);
 * - 400 `invalid_request` for an unreadable body or invalid JSON.
 * The result is `unknown`: callers validate it with zod.
 */
export async function readJsonBody(
  req: Request,
  maxBytes: number = MAX_BODY_BYTES
): Promise<unknown> {
  const declared = req.headers.get("content-length")
  if (declared !== null) {
    const n = Number(declared)
    if (Number.isFinite(n) && n > maxBytes) {
      throw new ApiError("payload_too_large", 413)
    }
  }

  let bytes: Uint8Array
  try {
    bytes = new Uint8Array(await req.arrayBuffer())
  } catch {
    throw new ApiError("invalid_request", 400)
  }
  if (bytes.byteLength > maxBytes) {
    throw new ApiError("payload_too_large", 413)
  }

  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown
  } catch {
    throw new ApiError("invalid_request", 400)
  }
}
