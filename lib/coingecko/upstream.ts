export type CgNumericValue = string | number | null

export type CgRwaAssetType = "stock" | "commodity" | "etf"

export interface CgRwaListItem {
  id: string
  symbol: string
  name: string
  asset_type: CgRwaAssetType
}

export interface CgRwaTokenizedMarketData {
  current_price?: number | null
  market_cap?: number | null
  total_volume?: number | null
  high_24h?: number | null
  low_24h?: number | null
  price_change_24h?: number | null
  price_change_percentage_24h?: number | null
  market_cap_change_24h?: number | null
  market_cap_change_percentage_24h?: number | null
  last_updated?: string | null
  sparkline_in_7d?: { price?: number[] }
  price_change_percentage_1h_in_currency?: number | null
  price_change_percentage_24h_in_currency?: number | null
  price_change_percentage_7d_in_currency?: number | null
  price_change_percentage_14d_in_currency?: number | null
  price_change_percentage_30d_in_currency?: number | null
  price_change_percentage_200d_in_currency?: number | null
  price_change_percentage_1y_in_currency?: number | null
}

export interface CgRwaMarket {
  id: string
  symbol: string
  name: string
  asset_type: CgRwaAssetType
  image?: string | null
  tokenized_market_data?: CgRwaTokenizedMarketData | null
}

export interface CgRwaToken {
  id: string
  symbol: string
  name: string
  platforms?: Record<string, string>
  issuer_details?: { id?: string; name?: string }
}

export interface CgRwaDetail {
  id: string
  symbol: string
  name: string
  asset_type: CgRwaAssetType
  image?: {
    thumb?: string | null
    small?: string | null
    large?: string | null
  }
  web_slug?: string
  tokens?: CgRwaToken[]
  tokenized_market_data?: CgRwaTokenizedMarketData | null
  last_updated?: string | null
}

export interface CgSimplePriceResponse {
  data?: {
    id?: string
    type?: string
    attributes?: {
      token_prices?: Record<string, CgNumericValue>
      market_cap_usd?: Record<string, CgNumericValue>
      h24_volume_usd?: Record<string, CgNumericValue>
      h24_price_change_percentage?: Record<string, CgNumericValue>
      total_reserve_in_usd?: Record<string, CgNumericValue>
      last_trade_timestamp?: Record<string, CgNumericValue>
    }
  }
}

export interface CgTokenAttributes {
  address?: string
  name?: string
  symbol?: string
  decimals?: number
  image_url?: string | null
  coingecko_coin_id?: string | null
  total_supply?: CgNumericValue
  normalized_total_supply?: CgNumericValue
  price_usd?: CgNumericValue
  fdv_usd?: CgNumericValue
  total_reserve_in_usd?: CgNumericValue
  volume_usd?: { h24?: CgNumericValue }
  market_cap_usd?: CgNumericValue
  last_trade_timestamp?: CgNumericValue
}

export interface CgTokenResource {
  id?: string
  type?: string
  attributes?: CgTokenAttributes
  relationships?: {
    top_pools?: { data?: { id?: string; type?: string }[] }
  }
}

export interface CgTokenDataResponse {
  data?: CgTokenResource
  included?: CgPoolResource[]
}

export interface CgMultiTokenDataResponse {
  data?: CgTokenResource[]
  included?: CgPoolResource[]
}

export interface CgPoolResource {
  id?: string
  type?: string
  attributes?: {
    base_token_price_usd?: CgNumericValue
    quote_token_price_usd?: CgNumericValue
    base_token_price_quote_token?: CgNumericValue
    quote_token_price_base_token?: CgNumericValue
    address?: string
    name?: string
    pool_created_at?: string | null
    token_price_usd?: CgNumericValue
    fdv_usd?: CgNumericValue
    market_cap_usd?: CgNumericValue
    price_change_percentage?: Record<string, CgNumericValue>
    volume_usd?: Record<string, CgNumericValue>
    reserve_in_usd?: CgNumericValue
    last_trade_timestamp?: CgNumericValue
  }
  relationships?: {
    base_token?: { data?: { id?: string; type?: string } }
    quote_token?: { data?: { id?: string; type?: string } }
    dex?: { data?: { id?: string; type?: string } }
  }
}

export interface CgTokenInfoResponse {
  data?: {
    id?: string
    type?: string
    attributes?: {
      address?: string
      name?: string
      symbol?: string
      decimals?: number
      image_url?: string | null
      coingecko_coin_id?: string | null
      gt_score?: number | null
      gt_verified?: boolean | null
      holders?: {
        count?: number | null
        distribution_percentage?: Record<string, CgNumericValue>
        last_updated?: string | null
      }
      mint_authority?: string | null
      freeze_authority?: string | null
      is_honeypot?: string | null
    }
  }
}

export interface CgTopHoldersResponse {
  data?: {
    id?: string
    type?: string
    attributes?: {
      last_updated_at?: string | null
      holders?: {
        rank?: number
        address?: string
        label?: string | null
        amount?: CgNumericValue
        percentage?: CgNumericValue
        value?: CgNumericValue
        explorer_url?: string | null
      }[]
    }
  }
}

export interface CgRwaMarketChartResponse {
  tokenized_prices?: [number, number][]
  tokenized_market_caps?: [number, number][]
  tokenized_total_volumes?: [number, number][]
}

export interface CgOhlcvResponse {
  data?: {
    id?: string
    type?: string
    attributes?: {
      ohlcv_list?: [number, number, number, number, number, number][]
    }
  }
  meta?: {
    base?: {
      name?: string
      symbol?: string
      coingecko_coin_id?: string | null
      address?: string
    }
    quote?: {
      name?: string
      symbol?: string
      coingecko_coin_id?: string | null
      address?: string
    }
  }
}

export interface CgWalletBalanceRow {
  network?: string
  address?: string
  token_type?: string
  name?: string
  symbol?: string
  decimals?: number
  coingecko_coin_id?: string | null
  balance_raw?: string
  balance?: string | null
  price_usd?: CgNumericValue
  value_usd?: CgNumericValue
  h24_price_change_percentage?: CgNumericValue
  total_reserve_in_usd?: CgNumericValue
}

export interface CgWalletBalancesResponse {
  data?: {
    id?: string
    type?: string
    attributes?: {
      wallet_address?: string
      total_value_usd?: CgNumericValue
      total_holdings?: number
      networks?: {
        network?: string
        value_usd?: CgNumericValue
        holdings?: number
        last_updated_at?: string | null
      }[]
      balances?: CgWalletBalanceRow[]
    }
  }
}

export interface CgWalletPnlTokenRow {
  network?: string
  address?: string
  name?: string
  symbol?: string
  decimals?: number
  realized_pnl_usd?: CgNumericValue
  unrealized_pnl_usd?: CgNumericValue
  average_buy_price_usd?: CgNumericValue
  average_sell_price_usd?: CgNumericValue
  total_buy_count?: number
  total_sell_count?: number
  total_buy_token_amount?: CgNumericValue
  total_sell_token_amount?: CgNumericValue
  total_buy_usd?: CgNumericValue
  total_sell_usd?: CgNumericValue
}

export interface CgWalletPnlResponse {
  data?: {
    id?: string
    type?: string
    attributes?: {
      wallet_address?: string
      total_realized_pnl_usd?: CgNumericValue
      total_unrealized_pnl_usd?: CgNumericValue
      total_tokens?: number
      networks?: {
        network?: string
        realized_pnl_usd?: CgNumericValue
        unrealized_pnl_usd?: CgNumericValue
        tokens?: number
      }[]
      token_stats?: CgWalletPnlTokenRow[]
    }
  }
}
