import "server-only"

// `withCompliance(kind, handler, options?)`: the route wrapper every API
// route except the cron uses, as
// `withServerMetrics(ROUTE, withCompliance(kind, handler))` (design §7, §8).
// The pipeline lives in lib/compliance/pipeline.ts (pure, tested); this
// module binds the per-instance rate limiter and Chainalysis screening.
import { createWithCompliance } from "@/lib/compliance/pipeline"
import { screenWallet } from "@/lib/compliance/sanctions.server"
import { createLimiter } from "@/lib/http/rate-limit"

export {
  ComplianceError,
  type BuildCheckInput,
  type ComplianceCtx,
  type ComplianceHandler,
  type ComplianceOptions,
  type RouteKind,
} from "@/lib/compliance/pipeline"

const limiter = createLimiter()

export const withCompliance = createWithCompliance({ limiter, screenWallet })
