import { formatPostDate } from "@/content/blog"

// The classes sit on the <time> element itself rather than inside a <Num>,
// which is why this file is on the font-mono allowlist. `tabular-nums`
// equalises figure widths, and formatPostDate zero-pads the day, so dates
// line up down the blog index's column.

interface PostDateProps {
  iso: string
}

export function PostDate({ iso }: PostDateProps) {
  return (
    <time
      dateTime={iso}
      className="font-mono tabular-nums text-sm text-muted-foreground"
    >
      {formatPostDate(iso)}
    </time>
  )
}
