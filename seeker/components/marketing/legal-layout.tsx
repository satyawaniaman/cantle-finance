import { COMPANY } from "@/components/marketing/company"
import { NavLink } from "@/components/marketing/nav-link"
import { Prose } from "@/components/marketing/prose"
import { formatPostDate } from "@/content/blog"
import { cn } from "@/lib/utils"

// The shared legal-page layout (the gloam.trade pattern): a sticky
// "Documents" nav on the left with the active document marked; LEGAL
// eyebrow, title, "Last updated", a hairline, then clean prose on the
// right. On mobile the document list becomes a horizontal scroller above
// the title.
//
// `current` comes from the page itself (a server component), so no
// usePathname island is needed for the active state.

const DOCS = [
  { slug: "terms", href: "/terms", label: "Terms of Service" },
  { slug: "privacy", href: "/privacy", label: "Privacy Policy" },
  { slug: "cookies", href: "/cookies", label: "Cookie Policy" },
  { slug: "risk", href: "/risk", label: "Risk Disclosures" },
]

interface LegalLayoutProps {
  /** Slug of the active document (one of DOCS[].slug). */
  current: string
  title: string
  children: React.ReactNode
}

export function LegalLayout({ current, title, children }: LegalLayoutProps) {
  return (
    <section className="py-16 sm:py-24">
      <div className="grid w-full gap-10 lg:grid-cols-[180px_minmax(0,1fr)] lg:gap-12">
        {/* Horizontal rail on mobile; sticky column from lg up. */}
        <nav
          aria-label="Documents"
          className="flex gap-5 overflow-x-auto border-b border-border pb-3 lg:sticky lg:top-28 lg:flex-col lg:self-start lg:border-b-0 lg:pb-0"
        >
          <p className="hidden text-xs font-semibold tracking-widest text-muted-foreground uppercase lg:block">
            Documents
          </p>
          {DOCS.map((doc) => {
            const active = doc.slug === current
            return (
              <NavLink
                key={doc.slug}
                href={doc.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "whitespace-nowrap",
                  active
                    ? "font-medium text-foreground"
                    : "text-muted-foreground"
                )}
              >
                {doc.label}
              </NavLink>
            )
          })}
        </nav>

        <article className="flex min-w-0 flex-col gap-8">
          <header className="flex flex-col gap-3">
            <p className="text-xs font-medium tracking-widest text-primary uppercase">
              Legal
            </p>
            <h1 className="font-sans text-4xl font-medium tracking-tight text-balance sm:text-5xl">
              {title}
            </h1>
            <p className="text-sm text-muted-foreground">
              Last updated{" "}
              <span className="font-mono tabular-nums">
                {formatPostDate(COMPANY.legalUpdated)}
              </span>
            </p>
          </header>
          <div className="border-t border-border" />
          <Prose>{children}</Prose>
        </article>
      </div>
    </section>
  )
}
