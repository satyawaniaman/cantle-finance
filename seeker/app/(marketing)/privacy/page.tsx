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
  title: "Privacy Policy",
  description:
    "What the Cantle app processes, where it lives, and the choices you have.",
  alternates: { canonical: "/privacy" },
}

export default function PrivacyPage() {
  return (
    <LegalLayout current="privacy" title="Privacy Policy">
      <Lead>
        This policy describes what the Cantle app processes, where that data
        lives, and the control you have over it. Cantle does not ask for your
        email to use the app.
      </Lead>

      <H2>1. Who we are</H2>
      <P>
        {COMPANY.legalName} ({COMPANY.address}) is responsible for the data
        described here. Contact us at {COMPANY.privacyEmail}.
      </P>

      <H2>2. What we process</H2>
      <List>
        <ListItem>
          <Strong>Wallet address</Strong> — when you connect, to read your
          balances and positions, build transactions, screen the wallet against
          sanctions lists, and credit Rewards points. Wallet addresses and
          on-chain transactions are public by nature.
        </ListItem>
        <ListItem>
          <Strong>Rewards records</Strong> — for wallets that earn points: the
          verified transaction signatures, points, referral code and referrer.
          The public leaderboard shows only a truncated wallet address.
        </ListItem>
        <ListItem>
          <Strong>Request metadata</Strong> — your country (from our hosting
          provider) to apply the region rules, and your IP address in memory for
          rate limiting. We do not store raw IP addresses.
        </ListItem>
        <ListItem>
          <Strong>Local storage</Strong> — your Terms acceptance, a referral
          code from a link, and Jupiter position ids, in your browser only.
          Details in the <TextLink href="/cookies">Cookie Policy</TextLink>.
        </ListItem>
      </List>

      <H2>3. Analytics (optional)</H2>
      <P>
        If you click <Strong>Accept all</Strong> in the cookie card, we load
        first-party PostHog analytics, proxied through our own domain (/ingest).
        Events are product-usage events with personal data stripped; they may
        include your wallet address. Analytics stays off until you allow it. We
        do not sell data and we do not run ad trackers.
      </P>

      <H2>4. Where the data lives (processors)</H2>
      <List>
        <ListItem>
          <Strong>Vercel</Strong> — hosting, request logs, firewall.
        </ListItem>
        <ListItem>
          <Strong>Privy</Strong> — wallet connection and embedded wallets.
        </ListItem>
        <ListItem>
          <Strong>Helius</Strong> — Solana RPC access.
        </ListItem>
        <ListItem>
          <Strong>Chainalysis</Strong> — sanctions screening of wallet
          addresses.
        </ListItem>
        <ListItem>
          <Strong>Neon</Strong> — the Postgres database holding Rewards records.
        </ListItem>
        <ListItem>
          <Strong>Jupiter</Strong> — swap quotes and prices (no personal data
          beyond the wallet address in a swap request).
        </ListItem>
        <ListItem>
          <Strong>PostHog (US cloud)</Strong> — product analytics, only after
          you opt in.
        </ListItem>
      </List>

      <H2>5. What we never do</H2>
      <List>
        <ListItem>We never custody funds or keys.</ListItem>
        <ListItem>We never store your raw IP address.</ListItem>
        <ListItem>We never sell personal data or run ad trackers.</ListItem>
      </List>

      <H2>6. Your rights</H2>
      <P>
        You can ask for access to, or deletion of, the Rewards records tied to
        your wallet by writing to{" "}
        <a
          href={`mailto:${COMPANY.privacyEmail}`}
          className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {COMPANY.privacyEmail}
        </a>
        . Deleting them removes your points. Analytics consent can be changed at
        any time via <Strong>Cookie settings</Strong>.
      </P>

      <H2>7. Retention</H2>
      <P>
        Rewards records are kept while Rewards runs or until you ask us to
        delete them. Screening results are cached for up to 24 hours. Consent
        choices follow the durations in the Cookie Policy.
      </P>

      <H2>8. Changes</H2>
      <P>
        We may update this policy; the &quot;Last updated&quot; date reflects
        the latest revision.
      </P>
    </LegalLayout>
  )
}
