// The only numeral wrapper in the marketing group: `font-mono tabular-nums`
// lives here and nowhere else, so every rendered numeral lines up down a
// column (.kiro/steering/design.md, "Numerals").
//
// `tabular-nums` is globals.css's own @utility -- it emits
// `tabular-nums lining-nums slashed-zero` plus font-feature-settings
// "tnum","zero". Use the utility; never hand-write font-variant-numeric.
//
// Three files style numerals without going through <Num>, each for a stated
// reason: post-date.tsx (the classes belong on the <time> element),
// what-we-compare.tsx (on the <td>, so the column keeps its width when a real
// value lands), and supported-xstocks.tsx (a ticker symbol is a mono-set
// identifier, not a numeral). prose/code.tsx is mono because code is mono.

interface NumProps {
  children: React.ReactNode
}

export function Num({ children }: NumProps) {
  return <span className="font-mono tabular-nums">{children}</span>
}
