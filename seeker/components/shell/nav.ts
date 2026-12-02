// The top nav (.kiro/steering/single-app.md, design.md "Layout"): the
// primary app links, then a "Resources" menu that keeps the rest of the order
// (Security, Docs) and adds the content routes. Docs is the on-site /docs
// route, not an external link. The mobile sheet lists both groups.

export interface NavItem {
  href: string
  label: string
}

export const NAV: readonly NavItem[] = [
  { href: "/", label: "Dashboard" },
  { href: "/stocks", label: "Stocks" },
  { href: "/swap", label: "Swap" },
  { href: "/cantle", label: "$CANTLE" },
]

export const RESOURCES: readonly NavItem[] = [
  { href: "/issuers", label: "Issuers" },
  { href: "/security", label: "Security" },
  { href: "/docs", label: "Docs" },
  { href: "/blog", label: "Blog" },
  { href: "/whitepaper", label: "Whitepaper" },
  { href: "/about", label: "About" },
]

/** True when `pathname` is `href` or a page below it ("/" matches only "/"). */
export function isNavActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(`${href}/`)
}
