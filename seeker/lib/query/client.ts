import { QueryClient } from "@tanstack/react-query"

// One QueryClient per app, created once in app/providers.tsx.
// Query keys follow `[protocol, resource, ...params]`, for example
// `["kamino", "reserves", KAMINO_XSTOCKS_MARKET]`.
export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        refetchOnWindowFocus: false,
        retry: 1,
      },
    },
  })
}
