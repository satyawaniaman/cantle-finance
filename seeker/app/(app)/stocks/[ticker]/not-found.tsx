import Link from "next/link"
import { IconSearch } from "@tabler/icons-react"

import { EmptyState } from "@/components/shell/empty-state"
import { Button } from "@/components/ui/button"

export default function StockNotFound() {
  return (
    <section className="rounded-xl border border-border bg-card">
      <EmptyState
        icon={IconSearch}
        title="Stock not found"
        hint="That ticker is not in Cantle's verified tokenized-stock registry."
        action={
          <Button render={<Link href="/stocks" prefetch={false} />}>
            Browse stocks
          </Button>
        }
      />
    </section>
  )
}
