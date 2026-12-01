import {
  Callout,
  H2,
  Lead,
  List,
  ListItem,
  Num,
  P,
  Strong,
} from "@/components/marketing/prose"
import { TextLink } from "@/components/marketing/text-link"
import type { BlogPostMeta } from "@/content/blog"

export const meta: BlogPostMeta = {
  slug: "cantle-token-launch",
  title: "$CANTLE launches 4 November on Meteora DAMM v2",
  description:
    "One billion tokens, a direct open-market launch and a flat 2% pool fee — no presale, no private round, no ICO. What is decided, and what publishes at launch.",
  date: "2026-10-13",
}

export default function CantleTokenLaunch() {
  return (
    <>
      <Callout>
        Update, 30 October 2026: $CANTLE&apos;s mechanics (weekly buybacks,
        burns, and staker rewards) are now documented in{" "}
        <TextLink href="/docs/token">the token docs</TextLink>. Waitlist points
        are now Rewards points, and they still do not convert into $CANTLE.
      </Callout>

      <Lead>
        $CANTLE goes from a plan to a market on 4 November 2026: one billion
        tokens, launched straight into a public liquidity pool on Solana. No
        presale, no private round, no ICO — the first buyer and the millionth
        trade on the same market.
      </Lead>

      <H2>What is decided</H2>
      <List>
        <ListItem>
          <Strong>Supply.</Strong> <Num>1,000,000,000</Num> $CANTLE, fixed.
        </ListItem>
        <ListItem>
          <Strong>Date.</Strong> 4 November 2026.
        </ListItem>
        <ListItem>
          <Strong>Venue.</Strong> A Meteora DAMM v2 liquidity pool — a direct
          open-market launch. Anyone can buy from the moment trading opens.
        </ListItem>
        <ListItem>
          <Strong>Fee.</Strong> The launch pool carries a flat <Num>2%</Num>{" "}
          trading fee.
        </ListItem>
        <ListItem>
          <Strong>Team.</Strong> <Num>5%</Num> of supply, vested linearly over
          six months with no cliff.
        </ListItem>
      </List>

      <H2>Why a direct launch</H2>
      <P>
        A presale sells the token to a few people at a price the team picks,
        then asks the market to agree. A direct launch skips the first half: the
        pool opens, the price is discovered in public, and every buyer faces the
        same curve from the same block. It is the launch model Meteora itself
        used for MET, and the one that fits a product whose whole pitch is
        honest comparison.
      </P>
      <P>
        The trade-off is real: a direct launch gives up presale proceeds, and
        the opening price is the market&apos;s, not ours. We are taking that
        trade anyway. If the token is worth owning, it should be worth owning at
        a price nobody set.
      </P>

      <H2>What &quot;no presale&quot; actually means</H2>
      <P>
        Nothing is sold before launch — no presale, no private round, no ICO, no
        discounted allocation for insiders. The only tokens not on the open
        market are the team&apos;s, and those vest over six months.
      </P>
      <P>
        One thing worth saying directly: Rewards points do not convert into
        $CANTLE. Points track app activity. They are not a claim on the token,
        and no relationship between the two exists at launch.
      </P>

      <H2>What publishes at launch</H2>
      <P>
        Three things are deliberately held back until launch day, so nothing on
        this site can drift from the token itself:
      </P>
      <List>
        <ListItem>
          <Strong>Utility</Strong> — what $CANTLE is for. It ships in the
          token&apos;s own document, not as a promise here. See{" "}
          <TextLink href="/docs/token">the token docs</TextLink>.
        </ListItem>
        <ListItem>
          <Strong>Initial liquidity</Strong> — the size and shape of the launch
          position.
        </ListItem>
        <ListItem>
          <Strong>The contract address</Strong> — announced only on official
          Cantle channels: this site, and the X and Telegram links in the
          footer.
        </ListItem>
      </List>
      <P>
        The full reference page is <TextLink href="/docs/token">Token</TextLink>{" "}
        in the docs — it updates as decisions are made.
      </P>

      <Callout variant="warning">
        Nothing on this site is an offer to sell, or a solicitation to buy, any
        token or security. Anyone selling a Cantle token before 4 November is
        not us.
      </Callout>
    </>
  )
}
