import type { Metadata } from "next"

import { COMPANY } from "@/components/marketing/company"
import { LegalLayout } from "@/components/marketing/legal-layout"
import {
  H2,
  Lead,
  List,
  ListItem,
  P,
  Strong,
} from "@/components/marketing/prose"
import { TextLink } from "@/components/marketing/text-link"

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "The terms that govern the use of the Cantle app.",
  alternates: { canonical: "/terms" },
}

export default function TermsPage() {
  return (
    <LegalLayout current="terms" title="Terms of Service">
      <Lead>
        These Terms of Service govern your use of the Cantle app at
        cantlefinance.xyz. You accept them before your first transaction, and
        again when they change.
      </Lead>

      <H2>1. Who we are</H2>
      <P>
        {COMPANY.legalName}, based in {COMPANY.jurisdiction} ({COMPANY.address}
        ), operates Cantle. You can reach us at {COMPANY.contactEmail}.
      </P>

      <H2>2. What Cantle is</H2>
      <P>
        Cantle is a <Strong>non-custodial Solana lending app</Strong>: it builds
        transactions for lending and borrowing on Kamino and Jupiter Lend, swaps
        through Jupiter, and $CANTLE staking on Streamflow, and it tracks
        Rewards points. It runs no smart contracts of its own and issues no
        stablecoin.
      </P>
      <List>
        <ListItem>
          Cantle does not lend, borrow, custody funds, or hold your keys.
        </ListItem>
        <ListItem>
          Cantle does not move, route, or refinance a position for you. Every
          action is initiated by you, built for the venue you picked, and signed
          in your own wallet.
        </ListItem>
        <ListItem>
          Buy orders execute through Jupiter&apos;s routing — Cantle runs no
          router of its own. Quotes, including every fee, are shown before you
          sign and can change before execution.
        </ListItem>
        <ListItem>
          The venues, the xStock issuers and the underlying blockchains are
          independent third parties. Their terms, not these, govern your
          position once it exists.
        </ListItem>
      </List>

      <H2>3. Eligibility and restricted jurisdictions</H2>
      <P>
        You must be of legal age and legally permitted to use the services. You
        may not use Cantle if you are located in, or a resident of, Cuba, Iran,
        North Korea, Syria, Russia, Belarus, or the Crimea, Sevastopol, Donetsk
        or Luhansk regions of Ukraine, or any other jurisdiction where
        crypto-asset services are prohibited, or if you are subject to
        sanctions. Wallets are screened against sanctions lists before any
        transaction is built.
      </P>
      <P>
        xStocks are not offered to US persons or to anyone in the United States
        (including its territories), Canada, the United Kingdom or Australia.
        You must not access xStock markets from those places or on behalf of
        such persons.
      </P>

      <H2>4. No advice</H2>
      <P>
        Nothing on Cantle is investment, legal, accounting, or tax advice, and
        nothing is an offer or solicitation. The ranking shows markets; the
        decision to borrow — and its consequences — are entirely yours.
      </P>

      <H2>5. No guarantee of accuracy or uptime</H2>
      <P>
        Rates, thresholds and liquidity figures come from the venues and may lag
        behind on-chain state or change without notice. We work to display them
        faithfully, but we do not warrant that any value is current or
        error-free, nor that the service will be uninterrupted.
      </P>

      <H2>6. Third-party risk</H2>
      <P>
        Borrowing on a protocol exposes you to that protocol&apos;s rules and
        smart contracts, oracle behavior, liquidity conditions, and the xStock
        issuer&apos;s tracking, redemption, and regulatory status. Cantle is not
        responsible for the acts, omissions, or failures of any third party.
      </P>

      <H2>7. Your responsibilities</H2>
      <List>
        <ListItem>
          You are solely responsible for your wallet, keys, devices and the
          transactions you sign.
        </ListItem>
        <ListItem>
          You are responsible for checking the terms on the protocol itself
          before confirming a transaction.
        </ListItem>
        <ListItem>
          You are responsible for your own tax and regulatory obligations.
        </ListItem>
      </List>

      <H2>8. Fees, points and $CANTLE</H2>
      <P>
        Cantle charges an origination fee on borrows and a platform fee on
        swaps, shown as separate lines before you sign. Rewards points have no
        monetary value, are not transferable, are not a claim on $CANTLE or any
        other asset, and may be adjusted or removed for abuse. $CANTLE gives no
        claim on Cantle&apos;s revenue or assets; buybacks and staking rewards
        are discretionary and may pause. Nothing here is investment advice or a
        promise of returns.
      </P>

      <H2>9. Prohibited use</H2>
      <List>
        <ListItem>
          No unlawful use, fraud, market manipulation, or violation of
          sanctions.
        </ListItem>
        <ListItem>
          No attempts to game Rewards (wash trading, referral fraud, or
          circumventing the region rules).
        </ListItem>
        <ListItem>
          No probing, attacking, or disrupting the service or its
          infrastructure.
        </ListItem>
      </List>

      <H2>10. Intellectual property</H2>
      <P>
        The Cantle name, logo, site design, and original content belong to us.
        Protocol names and xStock marks belong to their respective owners.
      </P>

      <H2>11. Disclaimers and limitation of liability</H2>
      <P>
        The service is provided &quot;as is&quot; and &quot;as available&quot;,
        without warranties of any kind, express or implied. To the maximum
        extent permitted by law, {COMPANY.legalName} is not liable for indirect,
        incidental, special, or consequential damages, nor for losses arising
        from third-party venues, xStock issuers, oracle data, network
        conditions, or transactions you sign.
      </P>

      <H2>12. Governing law</H2>
      <P>
        These terms are governed by the laws of {COMPANY.jurisdiction}, without
        regard to conflict-of-law rules.
      </P>

      <H2>13. Changes</H2>
      <P>
        We may update these terms. The &quot;Last updated&quot; date shows the
        latest revision; continued use after a change means you accept the
        revised terms.
      </P>

      <H2>14. Contact</H2>
      <P>
        Questions about these terms:{" "}
        <a
          href={`mailto:${COMPANY.contactEmail}`}
          className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {COMPANY.contactEmail}
        </a>
        . Privacy questions: see the{" "}
        <TextLink href="/privacy">Privacy Policy</TextLink>.
      </P>
    </LegalLayout>
  )
}
