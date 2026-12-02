"use client"

import {
  useIsFetching,
  useQueryClient,
  type Query,
} from "@tanstack/react-query"
import { IconRefresh } from "@tabler/icons-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

// Refetches every venue and Cantle read (design §3.4): the query keys that
// start with "kamino", "jupiter" or "cantle". Busy while any of them fetch.

const REFRESH_ROOTS: ReadonlySet<string> = new Set([
  "kamino",
  "jupiter",
  "cantle",
])

function isRefreshable(query: Query): boolean {
  return REFRESH_ROOTS.has(String(query.queryKey[0]))
}

export function RefreshButton() {
  const queryClient = useQueryClient()
  const fetching = useIsFetching({ predicate: isRefreshable }) > 0

  return (
    <Button
      variant="outline"
      size="icon-lg"
      aria-label="Refresh data"
      aria-busy={fetching}
      disabled={fetching}
      onClick={() =>
        void queryClient.invalidateQueries({ predicate: isRefreshable })
      }
    >
      <IconRefresh
        aria-hidden
        className={cn(fetching && "animate-spin motion-reduce:animate-none")}
      />
    </Button>
  )
}
