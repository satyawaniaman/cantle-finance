import type { Metadata } from "next"

import { COMPANY } from "@/components/marketing/company"
import { LegalLayout } from "@/components/marketing/legal-layout"
import {
  InlineCode,
  H2,
  Lead,
  List,
  ListItem,
  P,
  Strong,
} from "@/components/marketing/prose"
import { TextLink } from "@/components/marketing/text-link"

export const metadata: Metadata = {
  title: "Cookie Policy",
  description:
    "The cookies and local storage Cantle uses, what each one is for, and how to change your choice.",
  alternates: { canonical: "/cookies" },
}

export default function CookiesPage() {
  return (
    <LegalLayout current="cookies" title="Cookie Policy">
      <Lead>
        Cantle keeps a short list of essential storage and, only if you allow
        it, first-party analytics. This page lists everything by name.
      </Lead>

      <H2>1. Essential — always on</H2>
      <P>
        These keep the app working. They cannot be turned off individually
        because the features stop without them. Wallet sessions are handled by
        Privy under its own policy.
      </P>
      <List>
        <ListItem>
          <InlineCode>cantle:terms</InlineCode> — the Terms version you accepted
          and your region attestation, in localStorage. No expiry; a new Terms
          version asks again.
        </ListItem>
        <ListItem>
          <InlineCode>cantle:ref</InlineCode> — a referral code from a{" "}
          <InlineCode>?ref=</InlineCode> link, in localStorage, until it is
          linked to your wallet.
        </ListItem>
        <ListItem>
          <InlineCode>cantle:borrow:*</InlineCode> and{" "}
          <InlineCode>cantle:points-settle:*</InlineCode> — your Jupiter
          position ids and the last Rewards refresh time, in localStorage.
        </ListItem>
        <ListItem>
          <InlineCode>cantle-consent-v1</InlineCode> — your cookie choice
          (&quot;essential&quot; or &quot;all&quot;), in localStorage. No
          expiry; persists until you clear it or change your choice.
        </ListItem>
        <ListItem>
          <InlineCode>cantle-announce-v1</InlineCode> — remembers you dismissed
          the announcement bar, in localStorage. No expiry.
        </ListItem>
      </List>

      <H2>2. Analytics — only if you allow</H2>
      <P>
        PostHog product analytics, first-party, proxied through our own domain
        (/ingest).{" "}
        <Strong>
          Nothing analytics-related loads before you click &quot;Accept
          all&quot;
        </Strong>{" "}
        — the card defaults to opted-out, so no analytics cookie or event fires
        until then.
      </P>
      <List>
        <ListItem>
          Cookies and localStorage keys starting with{" "}
          <InlineCode>ph_</InlineCode> — PostHog identity and persistence,
          created only after opt-in. PostHog&apos;s own durations apply
          (typically up to 1 year for the identity cookie).
        </ListItem>
      </List>
      <P>
        Events are product-usage events with personal data stripped. We do not
        sell data and we do not run ad trackers.
      </P>

      <H2>3. What we never store</H2>
      <List>
        <ListItem>
          Your raw IP address — only a keyed hash (HMAC) for rate limiting.
        </ListItem>
        <ListItem>
          Your email on the public leaderboard — only a pseudonym.
        </ListItem>
      </List>

      <H2>4. How to change your choice</H2>
      <P>
        Use <Strong>Cookie settings</Strong> in the footer of any page — it
        reopens the cookie card so you can switch between{" "}
        <Strong>Essential only</Strong> and <Strong>Accept all</Strong>.
        Switching to Essential only stops analytics going forward; removing
        previously stored analytics cookies may also require clearing site data
        in your browser.
      </P>

      <H2>5. Questions</H2>
      <P>
        Privacy questions go to{" "}
        <a
          href={`mailto:${COMPANY.privacyEmail}`}
          className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {COMPANY.privacyEmail}
        </a>
        . See also the <TextLink href="/privacy">Privacy Policy</TextLink>.
      </P>
    </LegalLayout>
  )
}
