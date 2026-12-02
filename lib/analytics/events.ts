// Typed PostHog event catalog. Every event name and its properties live here
// before any call site uses them (catalog-first rule, see analytics.md).

import type { GeoPolicy } from "@/lib/compliance/geo"
import type { LaunchTicker, Protocol } from "@/lib/jupiter/xstocks"
import type { MarketId } from "@/lib/markets/types"

// Re-exported so existing importers of these types from events keep working.
export type { LaunchTicker, Protocol }

export type TxAction =
  | "deposit"
  | "withdraw"
  | "borrow"
  | "repay"
  | "deposit_and_borrow"
  | "repay_and_withdraw"
  | "swap"
  | "stake"
  | "unstake"
  | "claim"
export type FeatureArea =
  | "auth"
  | "compare"
  | "borrow"
  | "positions"
  | "system"
  | "lend"
  | "swap"
  | "rewards"
  | "token"
  | "compliance"
  | "content"

/**
 * Revenue attribution, required on every tx-flow event (lend, swap, stake;
 * analytics.md "Revenue attribution").
 */
export interface BorrowRevenueProps {
  protocol: Protocol
  /** Any asset symbol, not only a tokenized stock. */
  ticker: string
  /** Registry issuer when the asset is a tokenized-stock variant. */
  issuer?: string | null
  /** Registry variant id (`issuer:chain:address`) for tokenized-stock legs. */
  variant_id?: string | null
  /** The market the tx was built for, or "swap" / "staking". */
  market_id: MarketId | "swap" | "staking"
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
  /** One per blog post view, fired client-side. */
  blog_post_viewed: { slug: string }
  // Compliance (design §16, §23)
  /** The terms gate was accepted for this ToS version. */
  terms_accepted: { version: string }
  /** A geo notice (e.g. "Tokenized stocks aren't available") was shown. */
  geo_notice_viewed: { policy: GeoPolicy }
  // Swap (design §13, §23)
  /** A Metis quote was shown (once per fresh quote). */
  swap_quoted: {
    input_mint: string
    output_mint: string
    /** 0 when no platform fee was quoted. */
    platform_fee_bps: number
    price_impact_pct: number
  }
  // Rewards (design §14, §23)
  /** One per points claim, server side. Wallet addresses are not PII here. */
  points_claimed: {
    outcome:
      | "credited"
      | "already_credited"
      | "no_points"
      | "xstock_restricted"
      | "rejected"
    reason: string | null
  }
  /** A referee bound a referral code. */
  referral_bound: { referrer_account: string }
}

export type EventName = keyof EventMap

/** Feature area per event, so callers never pass `feature_area` manually. */
export const EVENT_AREA: Record<EventName, FeatureArea> = {
  wallet_connected: "auth",
  privy_login: "auth",
  ticker_selected: "compare",
  comparison_viewed: "compare",
  tx_build_started: "lend",
  tx_built: "lend",
  tx_sign_requested: "lend",
  tx_signed: "lend",
  tx_confirmed: "lend",
  tx_failed: "lend",
  rpc_usage: "system",
  server_fn_invoked: "system",
  sdk_tx_built: "system",
  blog_post_viewed: "content",
  terms_accepted: "compliance",
  geo_notice_viewed: "compliance",
  swap_quoted: "swap",
  points_claimed: "rewards",
  referral_bound: "rewards",
}
