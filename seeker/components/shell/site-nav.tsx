"use client"

import {
  IconBrandTelegram,
  IconBrandX,
  IconChevronDown,
  IconMenu2,
} from "@tabler/icons-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"

import { CantleMark } from "@/components/marketing/cantle-mark"
import { SOCIALS } from "@/components/marketing/company"
import { NetworkStatus } from "@/components/shell/network-status"
import { isNavActive, NAV, RESOURCES } from "@/components/shell/nav"
import { RefreshButton } from "@/components/shell/refresh-button"
import { WalletButton } from "@/components/shell/wallet-button"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { cn } from "@/lib/utils"

// The top nav (design.md "Layout"): the Cantle mark, three primary links,
// and a "Resources" menu with Security, Docs, the content routes and the
// X / Telegram links. The active link is brighter text, with no pill. On the
// right: refresh, network status and the wallet button. Below lg every
// route moves into a left sheet; the network status joins it below sm.

const LINK =
  "rounded-md px-3 py-2 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring"

const SOCIAL_ICONS = { X: IconBrandX, Telegram: IconBrandTelegram } as const

function linkTone(active: boolean) {
  return active
    ? "font-medium text-foreground"
    : "text-muted-foreground hover:text-foreground"
}

function ResourcesMenu({ pathname }: { pathname: string }) {
  const active = RESOURCES.some((item) => isNavActive(pathname, item.href))
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          LINK,
          "group inline-flex items-center gap-1",
          linkTone(active)
        )}
      >
        Resources
        <IconChevronDown
          aria-hidden
          className="size-3.5 transition-transform duration-150 ease-out group-data-popup-open:rotate-180 motion-reduce:transition-none"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" sideOffset={8} className="w-48">
        {RESOURCES.map((item) => (
          <DropdownMenuLinkItem
            key={item.href}
            render={<Link href={item.href} />}
            aria-current={isNavActive(pathname, item.href) ? "page" : undefined}
            className="px-2 py-1.5"
          >
            {item.label}
          </DropdownMenuLinkItem>
        ))}
        <DropdownMenuSeparator />
        <div className="flex gap-1 px-1 pb-0.5">
          {SOCIALS.map((social) => {
            const Icon = SOCIAL_ICONS[social.label]
            return (
              <DropdownMenuLinkItem
                key={social.href}
                href={social.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Cantle on ${social.label}`}
                className="size-8 justify-center px-0 py-0 text-muted-foreground"
              >
                <Icon aria-hidden className="size-4" />
              </DropdownMenuLinkItem>
            )
          })}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function SiteNav() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4 sm:px-6">
        <div className="lg:hidden">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              render={
                <Button variant="ghost" size="icon-lg" aria-label="Open menu" />
              }
            >
              <IconMenu2 aria-hidden />
            </SheetTrigger>
            <SheetContent side="left" className="w-72">
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                  <CantleMark className="size-6 text-brand" />
                  Cantle
                </SheetTitle>
              </SheetHeader>
              <nav aria-label="Main" className="flex flex-col gap-1 px-2">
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
              <div className="px-4 sm:hidden">
                <NetworkStatus />
              </div>
            </SheetContent>
          </Sheet>
        </div>

        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 rounded-md text-lg font-medium tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CantleMark className="size-7 text-brand" />
          <span className="hidden sm:inline">Cantle</span>
          <span className="sr-only sm:hidden">Cantle, Dashboard</span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-0.5 lg:flex">
          {NAV.map((item) => {
            const active = isNavActive(pathname, item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(LINK, linkTone(active))}
              >
                {item.label}
              </Link>
            )
          })}
          <ResourcesMenu pathname={pathname} />
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <RefreshButton />
          <NetworkStatus className="hidden sm:inline-flex" />
          <WalletButton />
        </div>
      </div>
    </header>
  )
}
