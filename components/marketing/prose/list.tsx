interface ProseLeafProps {
  children: React.ReactNode
}

// Markers are explicit: with no typography plugin, Tailwind's preflight
// leaves a bare <ul> unstyled and unmarked. Spacing is `space-y-2` rather
// than a flex gap -- `display: flex` on the <ul> would turn the items into
// flex items and drop their ::marker.

export function List({ children }: ProseLeafProps) {
  return (
    <ul className="list-disc space-y-2 pl-6 text-base leading-relaxed text-foreground">
      {children}
    </ul>
  )
}

export function ListItem({ children }: ProseLeafProps) {
  return <li>{children}</li>
}
