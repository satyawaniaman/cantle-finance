"use client"

import { useState } from "react"
import Link from "next/link"
import { Dialog } from "@base-ui/react/dialog"
import { IconMenu2 } from "@tabler/icons-react"

import { DOCS_GROUPS, docsHref } from "@/components/marketing/docs/docs-nav"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

// The below-lg docs menu: the same sidebar list in a sheet. Dialog (not
// Drawer): Base UI's Drawer needs a swipe contract the docs menu doesn't
// use.

export function DocsMenuButton({ active }: { active: string }) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        render={
          <Button variant="outline" size="sm" aria-label="Docs menu">
            <IconMenu2 aria-hidden />
            Menu
          </Button>
        }
      />
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-background/70 backdrop-blur-sm" />
        <Dialog.Viewport className="fixed inset-0 z-50 flex items-start overflow-y-auto">
          <Dialog.Popup className="flex w-full flex-col gap-5 border-b border-border bg-popover p-6 text-popover-foreground">
            <div className="flex items-center justify-between">
              <Dialog.Title className="text-base font-medium">
                Docs
              </Dialog.Title>
              <Dialog.Close
                render={
                  <Button variant="ghost" size="sm">
                    Close
                  </Button>
                }
              />
            </div>
            <nav aria-label="Docs" className="flex flex-col gap-5">
              {DOCS_GROUPS.map((group) => (
                <div key={group.group} className="flex flex-col gap-2">
                  <p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
                    {group.group}
                  </p>
                  {group.pages.map((page) => (
                    <Link
                      key={page.slug}
                      href={docsHref(page.slug)}
                      onClick={() => setOpen(false)}
                      aria-current={page.slug === active ? "page" : undefined}
                      className={cn(
                        "rounded-sm py-1.5 pl-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                        page.slug === active
                          ? "border-l-2 border-primary font-medium text-foreground"
                          : "border-l-2 border-transparent text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {page.title}
                    </Link>
                  ))}
                </div>
              ))}
              <div className="flex flex-col gap-2">
                <p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
                  Deeper
                </p>
                <Link
                  href="/whitepaper"
                  onClick={() => setOpen(false)}
                  aria-current={active === "whitepaper" ? "page" : undefined}
                  className={cn(
                    "rounded-sm py-1.5 pl-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    active === "whitepaper"
                      ? "border-l-2 border-primary font-medium text-foreground"
                      : "border-l-2 border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  Whitepaper
                </Link>
              </div>
            </nav>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
