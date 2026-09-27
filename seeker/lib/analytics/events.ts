// Typed PostHog event catalog. Every event name and its properties live here
// before any call site uses them (catalog-first rule, see analytics.md).

// Local declarations for now. Task 18.1 re-points these to lib/jupiter/xstocks
// and the shared Protocol type.
export type Protocol = "kamino" | "jupiter"
export type LaunchTicker =
  | "TSLAx"
  | "SPYx"
  | "QQQx"
  | "NVDAx"
  | "AAPLx"
  | "GOOGLx"
  | "METAx"
  | "MSTRx"
  | "HOODx"
  | "CRCLx"

export type TxAction = "deposit_and_borrow" | "borrow" | "repay" | "withdraw"
export type FeatureArea = "auth" | "compare" | "borrow" | "positions" | "system"

/** Revenue attribution, required on every borrow-flow tx event (Req 8.5). */
export interface BorrowRevenueProps {
  protocol: Protocol
  ticker: LaunchTicker
  action: TxAction
  /** Display USD, for PostHog sums. Never used for on-chain math. */
  usdc_amount: number
  /** Exact atomic amount as a decimal string. */
  usdc_amount_atomic: string
  referrer_account: string | null
}

export interface EventMap {
  // Funnel (Req 8.3)
  wallet_connected: {
    wallet_kind: "external" | "embedded"
    wallet_client: string
  }
  ticker_selected: { ticker: LaunchTicker; kamino_only: boolean }
  comparison_viewed: {
    ticker: LaunchTicker
    protocols_shown: Protocol[]
    best_apy_protocol: Protocol | null
  }
  tx_build_started: BorrowRevenueProps
  tx_built: BorrowRevenueProps & {
    tx_count: number
    bytes: number
    duration_ms: number
  }
  tx_sign_requested: BorrowRevenueProps & { tx_index: number }
  tx_signed: BorrowRevenueProps & { tx_index: number }
  tx_confirmed: BorrowRevenueProps & {
    tx_index: number
    signature: string
    duration_ms: number
  }
  tx_failed: BorrowRevenueProps & {
    stage: "build" | "sign" | "send" | "confirm"
    failure_kind: string
    message: string
  }
  // Cost attribution (Req 8.4)
  /** One per login, drives Privy MAU cost. */
  privy_login: { login_method: string; is_new_user: boolean }
  /** Aggregated per route/window by rpc-meter. Never emitted per RPC call. */
  rpc_usage: {
    surface: "client" | "server"
    route: string
    window_ms: number
    total_calls: number
    calls_by_method: Record<string, number>
  }
  server_fn_invoked: {
    route: string
    method: string
    status: number
    duration_ms: number
  }
  sdk_tx_built: {
    protocol: Protocol
    action: TxAction
    surface: "client" | "server"
    ix_count: number
    tx_count: number
    bytes: number
    duration_ms: number
  }
}

export type EventName = keyof EventMap

/** Feature area per event, so callers never pass `feature_area` manually. */
export const EVENT_AREA: Record<EventName, FeatureArea> = {
  wallet_connected: "auth",
  privy_login: "auth",
  ticker_selected: "compare",
  comparison_viewed: "compare",
  tx_build_started: "borrow",
  tx_built: "borrow",
  tx_sign_requested: "borrow",
  tx_signed: "borrow",
  tx_confirmed: "borrow",
  tx_failed: "borrow",
  rpc_usage: "system",
  server_fn_invoked: "system",
  sdk_tx_built: "system",
}
