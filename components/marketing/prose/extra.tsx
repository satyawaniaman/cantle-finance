import { Num } from "@/components/marketing/num"
import { cn } from "@/lib/utils"

// Docs prose extras — primitives the blog set doesn't cover: numbered
// Steps, a hairline Table, and a Definition row for glossary-style entries.

interface ProseLeafProps {
  children: React.ReactNode
  className?: string
}

/** Numbered how-to steps: a circled ordinal + a titled body per step. */
export function Steps({ children }: ProseLeafProps) {
  return <ol className="flex list-none flex-col gap-5">{children}</ol>
}

export function Step({
  n,
  title,
  children,
}: ProseLeafProps & { n: number; title: string }) {
  return (
    <li className="flex gap-4">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-medium text-accent-foreground">
        <Num>{n}</Num>
      </span>
      <div className="flex min-w-0 flex-col gap-1.5 pt-0.5">
        <p className="text-base font-medium text-foreground">{title}</p>
        <div className="text-base leading-relaxed text-foreground">
          {children}
        </div>
      </div>
    </li>
  )
}

/** A hairline table: head row in muted caps, rows split by border-bottom. */
export function Table({ children, className }: ProseLeafProps) {
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="w-full min-w-96 border-collapse text-left text-sm">
        {children}
      </table>
    </div>
  )
}

export function THead({ children }: ProseLeafProps) {
  return (
    <thead className="border-b border-border text-xs font-semibold tracking-widest text-muted-foreground uppercase">
      {children}
    </thead>
  )
}

export function TBody({ children }: ProseLeafProps) {
  return <tbody className="divide-y divide-border">{children}</tbody>
}

export function TR({ children }: ProseLeafProps) {
  return <tr>{children}</tr>
}

export function TH({ children, className }: ProseLeafProps) {
  return (
    <th className={cn("px-3 py-2.5 font-semibold", className)}>{children}</th>
  )
}

export function TD({ children, className }: ProseLeafProps) {
  return (
    <td className={cn("px-3 py-2.5 align-top text-foreground", className)}>
      {children}
    </td>
  )
}

/** A glossary entry: bold term, muted gloss, hairline-separated. */
export function Def({ term, children }: ProseLeafProps & { term: string }) {
  return (
    <div className="flex flex-col gap-1 border-b border-border pb-4 last:border-b-0">
      <dt className="text-base font-medium text-foreground">{term}</dt>
      <dd className="text-base leading-relaxed text-muted-foreground">
        {children}
      </dd>
    </div>
  )
}
