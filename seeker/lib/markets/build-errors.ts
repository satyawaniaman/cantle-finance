// Maps whatever a build route's pipeline throws onto the fixed error
// response of design §24. Pure, so the mapping is unit-tested.
//
// - ApiError / ComplianceError: its own code, status, extra fields, headers
// - TxTooLargeError: 422 `tx_too_large` with `{ stepMode, venueUrl? }`
//   (stepMode true only for a pair whose legs each fit alone, §10.2)
// - PriceUnavailableError: 503 `price_unavailable`
// - anything else: 502 `venue_error` (a library message never reaches the body)
import {
  ApiError,
  errorBody,
  type ErrorBody,
  type ErrorCode,
} from "@/lib/errors/messages"
import { PriceUnavailableError } from "@/lib/kamino/errors"
import { TxTooLargeError } from "@/lib/solana/tx-too-large"

export interface MappedBuildError {
  status: number
  code: ErrorCode
  body: ErrorBody
  headers?: Record<string, string>
  /** What the route logs: nothing, a warning, or an error (design §24). */
  log: "none" | "warn" | "error"
}

export function mapBuildError(err: unknown): MappedBuildError {
  if (err instanceof ApiError) {
    return {
      status: err.status,
      code: err.code,
      body: errorBody(err.code, err.extra),
      ...(err.headers ? { headers: err.headers } : {}),
      log: err.code === "simulation_failed" ? "warn" : "none",
    }
  }
  if (err instanceof TxTooLargeError) {
    const extra = err.stepMode
      ? { stepMode: true }
      : { stepMode: false, venueUrl: err.venueUrl ?? null }
    return {
      status: 422,
      code: "tx_too_large",
      body: errorBody("tx_too_large", extra),
      log: "warn",
    }
  }
  if (err instanceof PriceUnavailableError) {
    return {
      status: 503,
      code: "price_unavailable",
      body: errorBody("price_unavailable"),
      log: "warn",
    }
  }
  return {
    status: 502,
    code: "venue_error",
    body: errorBody("venue_error"),
    log: "error",
  }
}

/** The mapped error as a JSON Response with `cache-control: no-store`. */
export function buildErrorResponse(mapped: MappedBuildError): Response {
  return Response.json(mapped.body, {
    status: mapped.status,
    headers: { "cache-control": "no-store", ...mapped.headers },
  })
}
