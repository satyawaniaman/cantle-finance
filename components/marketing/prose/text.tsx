interface ProseLeafProps {
  children: React.ReactNode
}

export function P({ children }: ProseLeafProps) {
  return <p className="text-base leading-relaxed text-foreground">{children}</p>
}

export function Strong({ children }: ProseLeafProps) {
  return <strong className="font-medium">{children}</strong>
}
