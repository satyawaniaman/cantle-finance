// Slug → page component. The slugs must match docs-nav.ts exactly — the
// registry drives static params, the sidebar, search and the sitemap; this
// map drives the render. Overview is not here: it renders as /docs itself.

import type { ComponentType } from "react"

import {
  RateBasisPage,
  MarketHoursPage,
  HealthLiquidationPage,
  NonCustodialPage,
} from "@/components/marketing/docs/pages/mechanics"
import {
  BorrowingPage,
  DashboardPage,
  StakingPage,
  SwapPage,
} from "@/components/marketing/docs/pages/products"
import {
  BuybacksPage,
  CompliancePage,
  FeesPage,
  TokenPage,
  RisksPage,
  GlossaryPage,
  FaqPage,
  SecurityDocsPage,
} from "@/components/marketing/docs/pages/resources"
import {
  QuickstartPage,
  SupportedAssetsPage,
} from "@/components/marketing/docs/pages/start"
import { TokenizedStocksPage } from "@/components/marketing/docs/pages/stocks"

export const DOCS_CONTENT: Record<string, ComponentType> = {
  quickstart: QuickstartPage,
  "supported-assets": SupportedAssetsPage,
  dashboard: DashboardPage,
  borrowing: BorrowingPage,
  swap: SwapPage,
  staking: StakingPage,
  "tokenized-stocks": TokenizedStocksPage,
  "rate-basis": RateBasisPage,
  "health-liquidation": HealthLiquidationPage,
  "non-custodial": NonCustodialPage,
  "market-hours": MarketHoursPage,
  fees: FeesPage,
  token: TokenPage,
  buybacks: BuybacksPage,
  security: SecurityDocsPage,
  compliance: CompliancePage,
  risks: RisksPage,
  glossary: GlossaryPage,
  faq: FaqPage,
}
