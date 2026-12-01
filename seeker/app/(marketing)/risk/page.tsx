import type { Metadata } from "next"

import { LegalLayout } from "@/components/marketing/legal-layout"
import { H2, Lead, P } from "@/components/marketing/prose"
import { TextLink } from "@/components/marketing/text-link"

export const metadata: Metadata = {
  title: "Risk Disclosures",
  description:
    "The risks of borrowing USDC against tokenized stocks on third-party protocols.",
  alternates: { canonical: "/risk" },
}

export default function RiskPage() {
  return (
    <LegalLayout current="risk" title="Risk Disclosures">
      <Lead>
        Borrowing against volatile collateral carries real risk — including
        losing the collateral. Read this before you borrow. This is a
        disclosure, not advice.
      </Lead>

      <H2>1. Liquidation risk</H2>
      <P>
        If your collateral&apos;s value falls below the protocol&apos;s
        liquidation threshold, the protocol can liquidate your xStocks to cover
        the debt. Borrowing less than the maximum leaves a buffer, but no buffer
        makes a position liquidation-proof.
      </P>

      <H2>2. Oracle and price risk</H2>
      <P>
        Protocols value collateral through oracles. Oracle delays, deviations,
        or failures can misprice collateral and trigger events — including
        liquidation — that a spot price alone would not predict.
      </P>

      <H2>3. Smart-contract risk</H2>
      <P>
        Kamino and Jupiter Lend run on smart contracts. Bugs, exploits, or
        governance actions in those contracts — or in the contracts they depend
        on — can lead to loss of collateral or lent funds.
      </P>

      <H2>4. Rate variability</H2>
      <P>
        Borrow rates are variable and can change at any time as pool conditions
        move. A rate shown at one moment may not be the rate you pay next.
      </P>

      <H2>5. Liquidity risk</H2>
      <P>
        Available liquidity changes constantly. There may be no USDC to borrow
        when you want it, and no depth to exit a collateral position at a fair
        price when you need to.
      </P>

      <H2>6. xStock issuer and tracking risk</H2>
      <P>
        xStocks are issued by third parties. Their backing, tracking accuracy,
        redemption terms, and regulatory status are outside Cantle&apos;s
        control and can change — including suspension or unavailability in your
        jurisdiction.
      </P>

      <H2>7. Solana network risk</H2>
      <P>
        Congestion, outages, or consensus issues on Solana can delay or prevent
        transactions — including time-critical ones such as adding collateral
        before liquidation.
      </P>

      <H2>8. Swap and slippage risk</H2>
      <P>
        Swaps execute through third-party routing (Jupiter) across available
        liquidity. The quoted price can move before execution — larger orders
        face larger price impact and slippage. The quote, including every fee,
        is shown before you sign.
      </P>

      <H2>9. Supply-side and utilisation risk</H2>
      <P>
        Assets supplied to a lending venue earn yield from borrower interest.
        High utilisation can delay withdrawals: if most of the pool is lent out,
        liquidity for an immediate exit may be thin until positions repay or
        more supply arrives.
      </P>

      <H2>10. Labels are not advice; token and points risk</H2>
      <P>
        Any label such as &quot;cheapest&quot; is arithmetic on current venue
        data, not a recommendation. $CANTLE can lose all of its value; buybacks
        and staking rewards are discretionary and may pause. Rewards points have
        no monetary value. Not investment advice. No promise of returns.
      </P>

      <H2>11. Display lag and data freshness</H2>
      <P>
        Figures shown by Cantle may lag behind on-chain state, and oracle prices
        pause outside market hours. Cantle labels stale or paused markets in
        words and refuses to build a transaction against them; the values on the
        venue itself, at the moment you sign, are the ones that govern.
      </P>

      <H2>12. No refinance by Cantle</H2>
      <P>
        Cantle never moves or refinances a position for you. If better terms
        appear elsewhere, moving between venues is a decision — and a set of
        transactions — that is entirely yours.
      </P>

      <H2>13. What Cantle is not</H2>
      <P>
        Cantle is a non-custodial app. It does not lend, borrow, custody funds,
        issue a stablecoin, or advise. See the{" "}
        <TextLink href="/terms">Terms of Service</TextLink> for the full
        contract.
      </P>
    </LegalLayout>
  )
}
