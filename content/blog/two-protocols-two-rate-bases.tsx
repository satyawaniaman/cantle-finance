import {
  Callout,
  CodeBlock,
  H2,
  InlineCode,
  Lead,
  Num,
  P,
  Strong,
} from "@/components/marketing/prose"
import type { BlogPostMeta } from "@/content/blog"
import { isKaminoOnly, XSTOCKS } from "@/lib/jupiter/xstocks"

export const meta: BlogPostMeta = {
  slug: "two-protocols-two-rate-bases",
  title: "Two protocols quote borrow rates two different ways",
  description:
    "Jupiter Lend quotes a nominal rate in basis points and Kamino quotes an APY. Putting the raw numbers side by side compares two different quantities, so Cantle converts first.",
  date: "2026-10-06",
}

// Derived at render time rather than written as "4 of 10", so the prose can
// never drift from the registry.
const kaminoOnlyCount = XSTOCKS.filter(isKaminoOnly).length
const jupiterCount = XSTOCKS.length - kaminoOnlyCount

export default function TwoProtocolsTwoRateBases() {
  return (
    <>
      <Lead>
        The most dangerous comparison table is the one where both columns look
        like the same number and are not. Borrow rates are exactly that case:
        Jupiter Lend and Kamino both publish one, and they mean different
        things.
      </Lead>

      <H2>What each protocol actually publishes</H2>
      <P>
        Jupiter Lend&apos;s borrow vaults expose a{" "}
        <InlineCode>borrowRate</InlineCode> in basis points. It is a{" "}
        <Strong>nominal annual rate</Strong> — the per-period rate scaled up to
        a year, with nothing said about compounding.
      </P>
      <P>
        Kamino&apos;s reserves expose a <InlineCode>borrowApy</InlineCode>. That
        is an <Strong>annual percentage yield</Strong>: compounding is already
        folded in, which is the whole point of the APY convention.
      </P>
      <P>
        So the two fields answer different questions. A nominal rate tells you
        the rate at which interest is charged; an APY tells you what a year of
        that charging actually costs. Dropping both into adjacent columns puts a
        quantity next to its own under-statement and invites the reader to pick
        the smaller one.
      </P>

      <H2>The conversion</H2>
      <P>
        Going from a nominal rate to an APY means asking what the nominal rate
        compounds to over a year. Cantle applies the continuous-compounding
        form, which is one line:
      </P>
      <CodeBlock>
        {"const borrowRateAnnual = Math.expm1(bps / 10_000)"}
      </CodeBlock>
      <P>
        <InlineCode>expm1</InlineCode> rather than{" "}
        <InlineCode>Math.exp(x) - 1</InlineCode> because the rates in question
        are small, and <InlineCode>exp</InlineCode> of a small number lands very
        close to <InlineCode>1</InlineCode> — subtracting one there throws away
        the precision that mattered. <InlineCode>expm1</InlineCode> computes the
        same value without the cancellation.
      </P>
      <P>
        The division by ten thousand is just the basis-point unit. The
        interesting half is the exponential, and it is the half that makes the
        two protocols comparable.
      </P>

      <H2>Why this is a correctness rule, not a presentation choice</H2>
      <P>
        A normalisation that happens in the formatting layer is a normalisation
        that gets skipped. Cantle converts before anything is displayed and
        before anything is ranked, because the conversion is not monotonic
        across every pair of inputs you might hand it — two rates can swap order
        once compounding is accounted for. A comparison layer that sorted on the
        raw fields could name the wrong winner and still look internally
        consistent.
      </P>
      <P>
        It is also the one place where a subtle bug would be invisible on
        screen. Both columns would still show plausible-looking rates. The only
        protection is converting at the boundary and never letting a raw field
        reach a component.
      </P>

      <H2>Where the two protocols overlap</H2>
      <P>
        Not every xStock is listed on both. Of the <Num>{XSTOCKS.length}</Num>{" "}
        in Cantle&apos;s registry at launch, <Num>{jupiterCount}</Num> are
        listed on Jupiter Lend as well as Kamino, and{" "}
        <Num>{kaminoOnlyCount}</Num> are on Kamino alone.
      </P>
      <P>
        For that second group there is nothing to compare, and Cantle says so
        instead of rendering an empty second column and letting it read as a
        worse rate. Those tickers carry a tag in the grid, derived from the same
        registry field the comparison uses, so the two can never disagree.
      </P>

      <Callout>
        Cantle compares borrow terms. It is not investment advice, and a lower
        converted rate is not a recommendation to borrow.
      </Callout>
    </>
  )
}
