// There is no @tailwindcss/typography in the tree, so nothing styles raw
// HTML. These components *are* the styling -- a post composes them instead of
// writing <p> and <h2> and hoping a plugin picks them up.

interface ProseLeafProps {
  children: React.ReactNode
}

/**
 * The article-level container. Line length comes from `max-w-2xl`, a scale
 * value -- not a `ch`-based arbitrary class, which the locked theme forbids.
 */
export function Prose({ children }: ProseLeafProps) {
  return <div className="flex max-w-2xl flex-col gap-6">{children}</div>
}

/** The opening paragraph of a post. One step up from body copy. */
export function Lead({ children }: ProseLeafProps) {
  return (
    <p className="text-lg leading-relaxed text-muted-foreground">{children}</p>
  )
}
