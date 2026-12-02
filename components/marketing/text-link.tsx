import Link from "next/link"

import { cn } from "@/lib/utils"

// A transparent next/link wrapper for in-prose and in-copy links: underlined,
// with a real focus-visible ring. globals.css's `*` rule only sets
// `outline-ring/50`, which is not a focus-visible ring, so bare next/link has
// no visible keyboard focus at all.
//
// Nav-ish links (sidebars, footer, card titles) use nav-link.tsx
// instead -- an underline is wrong for a nav bar.
//
// `className` comes out first so an incoming class merges through `cn`
// instead of clobbering the focus ring; everything else -- including onClick
// and, under React 19, ref -- is spread onto the <a>. That forwarding is what
// lets this element be handed to a Base UI `render` prop, whose path ends in
// cloneElement(render, mergedProps).
//
// External and cross-host links do not go through TextLink; they are written
// as a plain <a ... rel="noreferrer"> at the call site.

type TextLinkProps = React.ComponentProps<typeof Link>

export function TextLink({ className, ...props }: TextLinkProps) {
  return (
    <Link
      {...props}
      className={cn(
        "rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
    />
  )
}
