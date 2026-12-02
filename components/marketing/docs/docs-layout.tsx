import { IconArrowLeft, IconArrowRight } from "@tabler/icons-react"

import { CopyPageButton } from "@/components/marketing/docs/copy-page-button"
import { DocsMenuButton } from "@/components/marketing/docs/docs-menu"
import { DocsSearch } from "@/components/marketing/docs/docs-search"
import {
  DOCS_GROUPS,
  docsHref,
  docsPrevNext,
} from "@/components/marketing/docs/docs-nav"
import { NavLink } from "@/components/marketing/nav-link"
import { formatPostDate } from "@/content/blog"
import { cn } from "@/lib/utils"

// The docs shell, inside the content group's max-w-4xl column: a sticky
// left sidebar with group headings and the active page marked, and the
// article beside it. Below lg the sidebar collapses behind a "Menu" button
// (docs-menu.tsx). The old right-hand "On this page" column was dropped:
// the 4xl column (design §3.4) leaves no room for a third column.
//
// `active` comes from the page itself — a server component knows its own
// slug, so no usePathname island is needed. Every page rendered through
// this shell lives in docs-nav.ts, which also drives prev/next.

interface DocsShellProps {
  /** Slug of the active page (docs-nav.ts), or "whitepaper". */
  active: string
  /** The "Last updated" date shown under the title (ISO). */
  updated?: string
  children: React.ReactNode
}

export function DocsNavList({ active }: { active: string }) {
  return (
    <nav aria-label="Docs" className="flex flex-col gap-6">
      {DOCS_GROUPS.map((group) => (
        <div key={group.group} className="flex flex-col gap-2.5">
          <p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
            {group.group}
          </p>
          <ul className="flex flex-col gap-2">
            {group.pages.map((page) => {
              const isActive = page.slug === active
              return (
                <li key={page.slug}>
                  <NavLink
                    href={docsHref(page.slug)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "block border-l-2 pl-3",
                      isActive
                        ? "border-primary font-medium text-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {page.title}
                  </NavLink>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
      {/* Deeper reading, outside the page registry. */}
      <div className="flex flex-col gap-2.5">
        <p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
          Deeper
        </p>
        <ul className="flex flex-col gap-2">
          <li>
            <NavLink
              href="/whitepaper"
              aria-current={active === "whitepaper" ? "page" : undefined}
              className={cn(
                "block border-l-2 pl-3",
                active === "whitepaper"
                  ? "border-primary font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              Whitepaper
            </NavLink>
          </li>
        </ul>
      </div>
    </nav>
  )
}

export function DocsShell({ active, updated, children }: DocsShellProps) {
  const { prev, next } = active === "whitepaper" ? {} : docsPrevNext(active)

  return (
    <section className="py-8 sm:py-12">
      <div className="grid w-full gap-10 lg:grid-cols-[180px_minmax(0,1fr)]">
        {/* Sticky sidebar — hidden below lg (the Menu button covers it). */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 max-h-[calc(100svh-7rem)] overflow-y-auto pb-8">
            <DocsNavList active={active} />
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-8">
          {/* Top bar: mobile menu, ⌘K search, copy page. */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="lg:hidden">
              <DocsMenuButton active={active} />
            </div>
            <DocsSearch />
            <CopyPageButton />
          </div>

          <article data-docs-article className="flex max-w-3xl flex-col gap-6">
            {children}
          </article>

          <div className="flex flex-col gap-6 border-t border-border pt-6">
            {updated ? (
              <p className="text-xs text-muted-foreground">
                Last updated{" "}
                <span className="font-mono tabular-nums">
                  {formatPostDate(updated)}
                </span>
              </p>
            ) : null}
            {(prev || next) && (
              <nav
                aria-label="Page"
                className="flex items-stretch justify-between gap-4"
              >
                {prev ? (
                  <NavLink
                    href={docsHref(prev.slug)}
                    className="group flex flex-1 items-center gap-2 rounded-xl border border-border px-4 py-3 text-foreground"
                  >
                    <IconArrowLeft
                      aria-hidden
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                    <span className="flex min-w-0 flex-col">
                      <span className="text-xs text-muted-foreground">
                        Previous
                      </span>
                      <span className="truncate text-sm font-medium">
                        {prev.title}
                      </span>
                    </span>
                  </NavLink>
                ) : (
                  <span className="flex-1" />
                )}
                {next ? (
                  <NavLink
                    href={docsHref(next.slug)}
                    className="group flex flex-1 items-center justify-end gap-2 rounded-xl border border-border px-4 py-3 text-right text-foreground"
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="text-xs text-muted-foreground">
                        Next
                      </span>
                      <span className="truncate text-sm font-medium">
                        {next.title}
                      </span>
                    </span>
                    <IconArrowRight
                      aria-hidden
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                  </NavLink>
                ) : (
                  <span className="flex-1" />
                )}
              </nav>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
