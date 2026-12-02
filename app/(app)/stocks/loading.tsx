import { PageHeader } from "@/components/shell/page-header"
import { StocksTableSkeleton } from "@/components/stocks/stocks-table"

export default function StocksLoading() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Stocks"
        subtitle="Real assets first, with every verified token variant visible before you trade."
      />
      <StocksTableSkeleton />
    </div>
  )
}
