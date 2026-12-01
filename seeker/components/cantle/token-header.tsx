import { IconExternalLink } from "@tabler/icons-react"

import { CantleMark } from "@/components/marketing/cantle-mark"
import { PageHeader } from "@/components/shell/page-header"
import { CANTLE_LAUNCH_COPY } from "@/lib/token/cantle"

// The $CANTLE page header: the mark and title, a one-line subtitle, and,
// once the mint is set, links to Jupiter and Solscan on the right. The
// price lives in the hero row below.

const SUBTITLE =
  "Launch details, Cantle fee revenue, weekly buybacks and staking."

export function TokenHeader({ mint }: { mint: string | null }) {
  return (
    <PageHeader
      title="$CANTLE"
      icon={<CantleMark className="size-7 text-primary" />}
      subtitle={
        mint
          ? SUBTITLE
          : `Launches ${CANTLE_LAUNCH_COPY.date} on ${CANTLE_LAUNCH_COPY.venue}.`
      }
      actions={
        mint ? (
          <span className="flex gap-4 text-sm">
            <a
              href={`https://jup.ag/swap/USDC-${mint}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-sm text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Jupiter <IconExternalLink aria-hidden className="size-3.5" />
            </a>
            <a
              href={`https://solscan.io/token/${mint}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-sm text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Solscan <IconExternalLink aria-hidden className="size-3.5" />
            </a>
          </span>
        ) : undefined
      }
    />
  )
}
