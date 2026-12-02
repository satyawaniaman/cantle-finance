import { formatUsdPrice } from "@/lib/format"
import type { StockAssetDetailDto } from "@/lib/stocks/dto"
import { cn } from "@/lib/utils"

function formatPct(value: number): string {
  const sign = value > 0 ? "+" : ""
  return `${sign}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`
}

function formatTime(iso: string | null): string {
  if (!iso) return "—"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function Logo({ asset }: { asset: StockAssetDetailDto }) {
  return (
    <span
      aria-hidden
      className="relative inline-flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary text-sm font-medium text-muted-foreground uppercase"
    >
      {asset.ticker.slice(0, 2)}
      {asset.logo ? (
        <span
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url("${asset.logo}")` }}
        />
      ) : null}
    </span>
  )
}

export function AssetHeader({ asset }: { asset: StockAssetDetailDto }) {
  const session = asset.marketSession ?? "unknown"
  return (
    <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <Logo asset={asset} />
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
              Fair value of one real share
            </p>
            <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight">
              {asset.name}
              <span className="ml-2 font-mono text-lg text-muted-foreground">
                {asset.ticker}
              </span>
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Market session: <span className="text-foreground">{session}</span>
              {" · "}price time {formatTime(asset.fairValueAt)}
            </p>
          </div>
        </div>
        <div className="sm:text-right">
          {asset.fairValueUsd === null ? (
            <p className="font-mono tabular-nums text-3xl text-muted-foreground">
              —
            </p>
          ) : (
            <p className="font-mono tabular-nums text-3xl font-semibold">
              ${formatUsdPrice(asset.fairValueUsd)}
            </p>
          )}
          {asset.change24hPct === null ? (
            <p className="mt-1 font-mono tabular-nums text-sm text-muted-foreground">
              24h —
            </p>
          ) : (
            <p
              className={cn(
                "mt-1 font-mono tabular-nums text-sm",
                asset.change24hPct >= 0 ? "text-success" : "text-destructive"
              )}
            >
              24h {formatPct(asset.change24hPct)}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}

export function AssetHeaderSkeleton() {
  return (
    <section
      aria-busy="true"
      className="rounded-xl border border-border bg-card p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <div className="size-12 cantle-skeleton rounded-full" />
        <div className="flex-1">
          <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
            Fair value of one real share
          </p>
          <div className="mt-2 h-7 w-56 cantle-skeleton rounded-md" />
          <div className="mt-2 h-4 w-72 max-w-full cantle-skeleton rounded-md" />
        </div>
      </div>
    </section>
  )
}
