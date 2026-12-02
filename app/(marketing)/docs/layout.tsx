// Route group for /docs. The shared chrome is rendered inside each page via
// DocsShell — a page knows its own slug (for sidebar active state and
// prev/next), a route-level layout does not, so the shell lives with the
// content rather than here. This file exists so the /docs segment is an
// explicit, documented place.

export default function DocsLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
