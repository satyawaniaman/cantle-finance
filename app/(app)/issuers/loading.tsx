import { PageHeader } from "@/components/shell/page-header"
import { Skeleton } from "@/components/ui/skeleton"

export default function IssuersLoading() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Issuers"
        subtitle="Who issues each tokenized stock, what holders actually hold, and which assets are represented."
      />
      <div aria-busy="true" className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-start gap-3">
              <Skeleton className="size-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-3">
              <Skeleton className="h-8" />
              <Skeleton className="h-8" />
              <Skeleton className="h-8" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
