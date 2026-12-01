// The request pipeline behind `withCompliance` (design §8). Pure: the rate
// limiter and the screening call are injected, so the order of checks is
// tested here and lib/compliance/guard.server.ts binds the real ones.
//
// Order:
//   0. IP rate limit → 429 `rate_limited` with `retry-after`
//   1. geo `blocked` → 451 `geo_blocked`, for every route kind
//   2. the handler parses its body; `ctx.screen(wallet)` applies the wallet
//      rate-limit axis (where the route has one), then screening
//   3. build routes call `ctx.checkBuild(...)`: terms 428 → xStock 451 →
//      screening 403 `sanctioned` / 503 `screening_unavailable`
// An `ApiError` thrown by the handler (or by these checks) becomes its fixed
// error response.
import { geoPolicyFromHeaders, type GeoPolicy } from "@/lib/compliance/geo"
import type { ScreeningResult } from "@/lib/compliance/sanctions"
import { TERMS_VERSION } from "@/lib/compliance/terms"
import {
  ApiError,
  type ErrorCode,
  type ErrorExtra,
} from "@/lib/errors/messages"
import {
  clientIpKey,
  type Limiter,
  type LimitResult,
  type RouteLimitName,
} from "@/lib/http/rate-limit"

export type RouteKind = "read" | "build"

export interface BuildCheckInput {
  owner: string
  termsVersion: string
  /** Computed by the handler from registry data, never from a client flag. */
  touchesXStock: boolean
}

export interface ComplianceCtx {
  geo: GeoPolicy
  /** Call after parsing the body, before building. Throws ComplianceError. */
  checkBuild(input: BuildCheckInput): Promise<void>
  /**
   * The wallet rate-limit axis (when the route's limit row has one), then
   * sanctions screening only. For the points claim, points settle, and
   * referral routes. A no-op screen when CHAINALYSIS_API_KEY is unset.
   */
  screen(wallet: string): Promise<void>
}

export class ComplianceError extends ApiError {
  constructor(
    code: ErrorCode,
    status: number,
    extra?: ErrorExtra,
    headers?: Record<string, string>
  ) {
    super(code, status, extra, headers)
    this.name = "ComplianceError"
  }
}

export interface ComplianceOptions {
  /** Limit row (design §7.4). Default: `build` for build routes, else `read`. */
  limit?: RouteLimitName
  /** Bucket scope. Default: the request path, so each route counts alone. */
  scope?: string
}

export interface ComplianceDeps {
  limiter: Limiter
  screenWallet(address: string): Promise<ScreeningResult>
}

export type ComplianceHandler = (
  req: Request,
  ctx: ComplianceCtx
) => Promise<Response>

function rateLimited(result: Extract<LimitResult, { ok: false }>) {
  return new ComplianceError("rate_limited", 429, undefined, {
    "retry-after": String(result.retryAfterSeconds),
  })
}

function pathOf(req: Request): string {
  try {
    return new URL(req.url).pathname
  } catch {
    return "unknown"
  }
}

export function createWithCompliance(deps: ComplianceDeps) {
  return function withCompliance(
    kind: RouteKind,
    handler: ComplianceHandler,
    options: ComplianceOptions = {}
  ): (req: Request) => Promise<Response> {
    const limit = options.limit ?? (kind === "build" ? "build" : "read")

    return async (req: Request) => {
      const scope = options.scope ?? pathOf(req)

      const ipHit = deps.limiter.hit(
        limit,
        { ip: clientIpKey(req.headers) },
        scope
      )
      if (!ipHit.ok) return rateLimited(ipHit).toResponse()

      const geo = geoPolicyFromHeaders(req.headers)
      if (geo === "blocked") {
        return new ComplianceError("geo_blocked", 451).toResponse()
      }

      async function runScreening(wallet: string): Promise<void> {
        let result: ScreeningResult
        try {
          result = await deps.screenWallet(wallet)
        } catch {
          // Fail closed: the check exists to stop a build.
          throw new ComplianceError("screening_unavailable", 503)
        }
        if (result === "flagged") throw new ComplianceError("sanctioned", 403)
      }

      const ctx: ComplianceCtx = {
        geo,
        async checkBuild({ owner, termsVersion, touchesXStock }) {
          if (termsVersion !== TERMS_VERSION) {
            throw new ComplianceError("terms_required", 428)
          }
          if (touchesXStock && geo === "xstock_restricted") {
            throw new ComplianceError("xstock_restricted", 451)
          }
          await runScreening(owner)
        },
        async screen(wallet) {
          const walletHit = deps.limiter.hit(limit, { wallet }, scope)
          if (!walletHit.ok) throw rateLimited(walletHit)
          await runScreening(wallet)
        },
      }

      try {
        return await handler(req, ctx)
      } catch (err) {
        if (err instanceof ApiError) return err.toResponse()
        throw err
      }
    }
  }
}
