interface ProseLeafProps {
  children: React.ReactNode
}

/**
 * A section heading inside a post. 20px, one step below the 30px Section
 * heading -- a heading inside an article should not outrank the heading above
 * it. `scroll-mt-16` matches Section, so a future in-post anchor clears the
 * sticky header.
 */
export function H2({ children }: ProseLeafProps) {
  return <h2 className="scroll-mt-16 text-xl font-medium">{children}</h2>
}

export function H3({ children }: ProseLeafProps) {
  return <h3 className="text-base font-medium">{children}</h3>
}
