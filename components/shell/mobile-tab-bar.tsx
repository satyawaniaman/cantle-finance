"use client"

import {
  IconArrowsExchange,
  IconChartCandle,
  IconCoin,
  IconHome2,
  IconMenu2,
} from "@tabler/icons-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"

import { CantleMark } from "@/components/marketing/cantle-mark"
import { NetworkStatus } from "@/components/shell/network-status"
import { isNavActive, NAV, RESOURCES } from "@/components/shell/nav"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { cn } from "@/lib/utils"

// The phone tab bar (reference: the mobile trading app's five persistent
// tabs). Under lg the primary routes sit at the thumb, and the fifth tab
// opens the same sheet the top nav used to hide behind a hamburger: every
// route, then the network status. The bar is fixed, so AppShell reserves
// its height. Desktop keeps the top nav unchanged.

const ICONS: Record<string, typeof IconHome2> = {
  "/": IconHome2,
  "/stocks": IconChartCandle,
  "/swap": IconArrowsExchange,
  "/cantle": IconCoin,
}

const ITEM =
  "flex min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring"

const LINK =
  "rounded-md px-3 py-2 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring"

function linkTone(active: boolean) {
  return active
    ? "font-medium text-foreground"
    : "text-muted-foreground hover:text-foreground"
}

export function MobileTabBar() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const resourcesActive = RESOURCES.some((item) =>
    isNavActive(pathname, item.href)
  )

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid h-14 w-full max-w-6xl grid-cols-5">
          {NAV.map((item) => {
            const Icon = ICONS[item.href] ?? IconHome2
            const active = isNavActive(pathname, item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  ITEM,
                  active ? "text-primary" : "text-muted-foreground"
                )}
              >
                <Icon aria-hidden className="size-5" />
                <span className="truncate">{item.label}</span>
              </Link>
            )
          })}
          <SheetTrigger
            render={
              <button
                type="button"
                className={cn(
                  ITEM,
                  resourcesActive ? "text-primary" : "text-muted-foreground"
                )}
              />
            }
          >
            <IconMenu2 aria-hidden className="size-5" />
            <span>More</span>
          </SheetTrigger>
        </div>
      </nav>
      <SheetContent side="left" className="w-72">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <CantleMark className="size-6 text-brand" />
            Cantle
          </SheetTitle>
        </SheetHeader>
        <nav
          aria-label="Main"
          className="flex flex-col gap-1 overflow-y-auto px-2 pb-4"
        >
          {NAV.map((item) => {
            const active = isNavActive(pathname, item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setOpen(false)}
                className={cn(LINK, "py-3 text-base", linkTone(active))}
              >
                {item.label}
              </Link>
            )
          })}
          <p className="px-3 pt-4 pb-1 text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
            Resources
          </p>
          {RESOURCES.map((item) => {
            const active = isNavActive(pathname, item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setOpen(false)}
                className={cn(LINK, "py-3 text-base", linkTone(active))}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>
        <div className="mt-auto border-t border-border px-4 py-3">
          <NetworkStatus />
        </div>
      </SheetContent>
    </Sheet>
  )
}
