import Link from "next/link"

import { cn } from "@/lib/utils"

// A transparent next/link wrapper for navigation: docs and legal sidebars,
// footer links, and a post card's title. No underline -- that is TextLink's
// job, and it is wrong for a nav bar.
//
// The focus ring is the reason this file exists. globals.css's `*` rule sets
// `outline-ring/50`, which is not a focus-visible ring, so bare next/link
// shows no keyboard focus. Every nav-ish link goes through here.
//
// Same forwarding contract as TextLink: `className` is pulled out and merged
// through `cn`, and every other prop -- onClick, ref, aria-* -- is spread
// onto the <a>. The shell's mobile sheet relies on the onClick half.

type NavLinkProps = React.ComponentProps<typeof Link>

export function NavLink({ className, ...props }: NavLinkProps) {
  return (
    <Link
      {...props}
      className={cn(
        "rounded-sm text-sm text-muted-foreground transition-colors duration-150 ease-out outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className
      )}
    />
  )
}
