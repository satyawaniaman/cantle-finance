"use client"

import { QueryClientProvider } from "@tanstack/react-query"
import { ReactQueryDevtools } from "@tanstack/react-query-devtools"
import posthog from "posthog-js"
import { PostHogProvider } from "posthog-js/react"
import { useEffect, useState, type ReactNode } from "react"

import { ThemeProvider } from "@/components/theme-provider"
import { capture } from "@/lib/analytics/client"
import { clientEnv } from "@/lib/env/client"
import { PrivyAuthProvider } from "@/lib/privy/provider"
import { makeQueryClient } from "@/lib/query/client"
import { getClientMeter } from "@/lib/solana/connection"

const RPC_FLUSH_INTERVAL_MS = 60_000

// Drains the client RPC meter into aggregated `rpc_usage` events: every 60 s
// and when the tab is hidden. The meter already buckets calls by
// `location.pathname` at call time, so each entry carries its own route.
function useRpcUsageFlush() {
  useEffect(() => {
    const flush = () => {
      for (const entry of getClientMeter().drain()) {
        capture("rpc_usage", entry)
      }
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") flush()
    }
    const interval = setInterval(flush, RPC_FLUSH_INTERVAL_MS)
    document.addEventListener("visibilitychange", onVisibilityChange)
    return () => {
      clearInterval(interval)
      document.removeEventListener("visibilitychange", onVisibilityChange)
    }
  }, [])
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(makeQueryClient)
  useRpcUsageFlush()

  return (
    <ThemeProvider>
      {/* posthog-js is inert without a key: instrumentation-client skips init. */}
      <PostHogProvider client={posthog}>
        <PrivyAuthProvider>
          <QueryClientProvider client={queryClient}>
            {children}
            {clientEnv.NEXT_PUBLIC_APP_ENV === "development" && (
              <ReactQueryDevtools />
            )}
          </QueryClientProvider>
        </PrivyAuthProvider>
      </PostHogProvider>
    </ThemeProvider>
  )
}
