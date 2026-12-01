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
import type { BlogPostMeta } from "@/content/blog"
import { XSTOCKS } from "@/lib/jupiter/xstocks"

export const meta: BlogPostMeta = {
  slug: "borrow-against-an-xstock",
  title: "What borrowing against an xStock actually involves",
  description:
    "Tokenized stocks can back a USDC loan without being sold. Here is what the collateral, the four terms that decide the deal, and the liquidation risk actually mean.",
  date: "2026-10-05",
}

// Read from the registry rather than typed: every row in lib/jupiter/xstocks
// carries the same decimal precision, so the prose can never drift from it.
const decimals = XSTOCKS[0].decimals

export default function BorrowAgainstAnXstock() {
  return (
    <>
      <Lead>
        Selling a position to raise cash closes it. Borrowing against it does
        not. That difference is the whole reason collateralised lending exists,
        and tokenized stocks on Solana make it available to a position that used
        to sit in a brokerage account.
      </Lead>

      <H2>What an xStock is</H2>
      <P>
        An xStock is a token issued by Backed Finance that tracks a single
        listed equity or index fund. Each one is a Token-2022 mint on Solana
        with <Num>{decimals}</Num> decimals, which means it behaves like any
        other SPL token: it sits in an associated token account, it transfers in
        one instruction, and a lending protocol can take custody of it as
        collateral.
      </P>
      <P>
        The mint address is the only thing that identifies it. Several tokens
        share these ticker symbols on Solana and most of them are not Backed
        issuance, so Cantle ships a fixed registry of{" "}
        <Num>{XSTOCKS.length}</Num> mints verified against Jupiter&apos;s token
        API rather than letting anyone paste in an address.
      </P>

      <H2>What a collateralised borrow is</H2>
      <P>
        You deposit the xStock into a lending market and draw USDC against it.
        The deposit is not a sale: the position stays yours, it keeps tracking
        the underlying stock, and you can withdraw it once the loan is repaid.
        What you give up is the ability to move it freely while the debt is
        open.
      </P>
      <P>
        Because the protocol is holding something whose price moves, it will
        never lend you the full value of the deposit. The gap between what the
        collateral is worth and what you are allowed to draw is the buffer that
        keeps the loan solvent when the market does something unhelpful.
      </P>

      <H2>The four terms that decide whether the deal is any good</H2>
      <P>
        Every lending market expresses the same bargain with the same four
        numbers. They are the four columns Cantle compares:
      </P>
      <List>
        <ListItem>
          <Strong>Max LTV</Strong> — the largest fraction of your
          collateral&apos;s value you may borrow. It caps the size of the loan.
        </ListItem>
        <ListItem>
          <Strong>Borrow APY</Strong> — what the debt costs you per year. It is
          variable: it moves with how much of the market&apos;s USDC is already
          lent out.
        </ListItem>
        <ListItem>
          <Strong>Liquidation threshold</Strong> — the point at which the
          protocol stops waiting. Always above max LTV, and the distance between
          the two is your room to be wrong.
        </ListItem>
        <ListItem>
          <Strong>Available liquidity</Strong> — how much USDC the market can
          actually hand you right now. A generous max LTV against an empty pool
          is not a loan.
        </ListItem>
      </List>
      <P>
        None of the four is a property of the xStock. They are properties of the
        market you borrow from, which is why the same collateral can be a good
        deal on one protocol and a poor one on another on the same afternoon.
      </P>

      <H2>Liquidation, stated plainly</H2>
      <P>
        If the collateral falls far enough that your debt crosses the
        liquidation threshold, the protocol sells part of your collateral to
        repay part of the loan, and it charges a penalty for doing so. Nobody
        calls you first. The position you were trying not to sell gets sold, at
        the worst possible moment, with a fee on top.
      </P>
      <P>
        Two things move you toward that line: the collateral falling, and the
        debt growing as interest accrues. The second one is slow and easy to
        forget, which is what makes a loan taken at the maximum LTV a different
        risk from the same loan taken at half of it.
      </P>

      <H2>Where Cantle fits</H2>
      <P>
        Cantle reads those terms live from both protocols, normalises them onto
        one basis, and ranks every eligible market for the amount you need. Then
        you pick a venue, and the transaction is built for the one you picked.
      </P>
      <P>
        It is non-custodial and it never moves a position between protocols or
        refinances one for you — not automatically, and not as a convenience. If
        a better rate appears somewhere else tomorrow, that is information, not
        an instruction, and acting on it stays your decision.
      </P>

      <Callout>
        Cantle compares borrow terms. It is not investment advice, and nothing
        here is a recommendation to borrow, to hold, or to sell.
      </Callout>
    </>
  )
}
