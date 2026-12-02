import { COMPANY } from "@/components/marketing/company"
import { DocsShell } from "@/components/marketing/docs/docs-layout"
import { Lead, Prose } from "@/components/marketing/prose"

// One docs article: the shell plus the page header (DOCS eyebrow, h1, lead)
// and the prose body. Every docs page composes this, so the header rhythm
// stays identical page to page.

interface DocsArticleProps {
  /** Slug of the active page in docs-nav.ts (drives sidebar + prev/next). */
  active: string
  title: string
  lead: string
  updated?: string
  children: React.ReactNode
}

export function DocsArticle({
  active,
  title,
  lead,
  updated = COMPANY.legalUpdated,
  children,
}: DocsArticleProps) {
  return (
    <DocsShell active={active} updated={updated}>
      <header className="flex flex-col gap-3">
        <p className="text-xs font-medium tracking-widest text-primary uppercase">
          Docs
        </p>
        <h1 className="font-sans text-4xl font-medium tracking-tight text-balance sm:text-5xl">
          {title}
        </h1>
        <Lead>{lead}</Lead>
      </header>
      <div className="border-t border-border" />
      <Prose>{children}</Prose>
    </DocsShell>
  )
}
