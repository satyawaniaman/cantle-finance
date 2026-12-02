// One import for a blog post:
//
//   import { Prose, H2, P, Num, ... } from "@/components/marketing/prose"
//
// Num is re-exported here on purpose, so a post never has a reason to
// hand-write `font-mono tabular-nums` -- or to forget it.

export { Num } from "@/components/marketing/num"
export { Callout } from "@/components/marketing/prose/callout"
export { CodeBlock, InlineCode } from "@/components/marketing/prose/code"
export {
  Def,
  Step,
  Steps,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from "@/components/marketing/prose/extra"
export { H2, H3 } from "@/components/marketing/prose/heading"
export { List, ListItem } from "@/components/marketing/prose/list"
export { Lead, Prose } from "@/components/marketing/prose/prose"
export { P, Strong } from "@/components/marketing/prose/text"
