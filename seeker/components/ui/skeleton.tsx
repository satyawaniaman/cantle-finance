import { cn } from "cn"

// A loading block sized to the value it stands in for. The calm shimmer and
// its reduced-motion fallback live in the `cantle-skeleton` utility
// (app/globals.css). Blocks are decorative; the busy container carries
// `aria-busy`.
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden
      className={cn("cantle-skeleton rounded-md", className)}
      {...props}
    />
  )
}

export { Skeleton }
