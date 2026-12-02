interface ProseLeafProps {
  children: React.ReactNode
}

// Mono here is not a numeral treatment -- code is monospaced by definition,
// which is why this file is on the font-mono allowlist alongside num.tsx.
//
// No syntax highlighting: that needs a dependency, and this spec adds none.

export function InlineCode({ children }: ProseLeafProps) {
  return (
    <code className="rounded-sm bg-muted px-2 font-mono text-sm">
      {children}
    </code>
  )
}

/**
 * A block of code. It carries its own `overflow-x-auto`, so a long line
 * scrolls inside the block instead of widening the page.
 */
export function CodeBlock({ children }: ProseLeafProps) {
  return (
    <pre className="overflow-x-auto rounded-lg bg-muted p-4 font-mono text-sm">
      <code>{children}</code>
    </pre>
  )
}
