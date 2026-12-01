import type { Metadata } from "next"

import {
  Callout,
  H2,
  Lead,
  List,
  ListItem,
  P,
  Prose,
  Strong,
} from "@/components/marketing/prose"
import { COMPANY } from "@/components/marketing/company"
import { DocsShell } from "@/components/marketing/docs/docs-layout"
import { TextLink } from "@/components/marketing/text-link"
import { PROTOCOL_LABELS } from "@/components/marketing/protocols"

export const metadata: Metadata = {
  title: "Whitepaper",
  description:
    "The design of Cantle: a non-custodial Solana lending app on Kamino and Jupiter Lend, with fees that fund $CANTLE buybacks.",
  alternates: { canonical: "/whitepaper" },
}

// The whitepaper, rendered inside the docs shell so the sidebar keeps
// working. Numbered sections, design level: it describes shipped behaviour,
// never promises. Living draft.

const REFERENCES = [
  { label: "Kamino Lend docs", href: "https://kamino.com/docs" },
  { label: "Jupiter Lend docs", href: "https://dev.jup.ag/docs/lend" },
  { label: "Jupiter Swap API", href: "https://dev.jup.ag/docs/swap-api" },
  {
    label: "Streamflow staking",
    href: "https://docs.streamflow.finance/en/articles/9675301-audits",
  },
  { label: "Squads v4", href: "https://docs.squads.so" },
] as const

export default function WhitepaperPage() {
  return (
    <DocsShell active="whitepaper" updated={COMPANY.legalUpdated}>
      <header className="flex flex-col gap-3">
        <p className="text-xs font-medium tracking-widest text-primary uppercase">
          Whitepaper
        </p>
        <h1 className="font-sans text-4xl font-medium tracking-tight text-balance sm:text-5xl">
          Cantle: non-custodial lending on Solana
        </h1>
        <Lead>
          One app over Kamino and Jupiter Lend, with every fee shown before you
          sign and fees that fund $CANTLE buybacks.
        </Lead>
      </header>

      <Callout>
        This paper is a living draft. It describes shipped behaviour; where it
        and the app differ, the app governs. Nothing here is an offer of
        securities or a token. Not investment advice. No promise of returns.
      </Callout>

      <div className="border-t border-border" />

      <Prose>
        <H2>1. Abstract</H2>
        <P>
          Cantle is a non-custodial Solana lending app. Users deposit, borrow,
          repay and withdraw on {PROTOCOL_LABELS.kamino} (the xStocks market and
          the Main market) and {PROTOCOL_LABELS.jupiter} (xStock vaults and
          Earn), swap through Jupiter, earn off-chain points, and stake $CANTLE
          on Streamflow. Cantle writes no smart contracts: every position stays
          native on the venue that holds it, and every transaction is built for
          the venue the user picks and signed in the user&apos;s wallet.
        </P>

        <H2>2. Venues</H2>
        <List>
          <ListItem>
            <Strong>Kamino Lend</Strong>: the isolated xStocks market (10
            xStocks against USDC) and the Main market (SOL, stablecoins, BTC,
            ETH and liquid staking tokens).
          </ListItem>
          <ListItem>
            <Strong>Jupiter Lend</Strong>: one vault per xStock collateral with
            USDC debt, and Earn (USDC, USDT).
          </ListItem>
          <ListItem>
            <Strong>Jupiter Swap</Strong> (Metis): swaps and buying xStocks.
          </ListItem>
          <ListItem>
            <Strong>Streamflow</Strong>: $CANTLE staking and the team vesting.
          </ListItem>
        </List>

        <H2>3. Lending and health</H2>
        <P>
          The Dashboard shows each pool&apos;s assets with deposits, borrows,
          max LTV, borrow weight, and deposit and borrow APY on one basis:
          Jupiter&apos;s nominal rates are converted with APY = e<sup>r</sup> −
          1; Kamino&apos;s APYs are used as-is. The action box computes the
          health factor before and after each action in exact integer math:
          collateral weighted by liquidation threshold over debt weighted by
          borrow weight, priced at the venue&apos;s liquidation price, and the
          liquidation price of the touched collateral. Borrow sizing uses the
          venue&apos;s operate price. The server re-checks every limit on fresh
          reads before it builds.
        </P>

        <H2>4. Architecture</H2>
        <List>
          <ListItem>
            <Strong>Read layer.</Strong> Server routes read each venue through
            its SDK or API into one market model, cached for seconds, with a
            degraded flag per venue.
          </ListItem>
          <ListItem>
            <Strong>Builders.</Strong> Server routes build unsigned v0
            transactions with the venues&apos; SDKs: compute-budget instructions
            first, a capped priority fee, Cantle&apos;s fee instruction where
            one applies, at most 1,232 bytes (pairs that do not fit become two
            steps), simulated on mainnet before the wallet opens.
          </ListItem>
          <ListItem>
            <Strong>One signing path.</Strong> The client checks the fee payer
            is the connected wallet, asks the wallet to sign, broadcasts, and
            confirms against the blockhash&apos;s last valid block height.
          </ListItem>
        </List>

        <H2>5. Fees</H2>
        <List>
          <ListItem>
            <Strong>Origination:</Strong> 0.10% of each borrow, in the borrowed
            token, appended to the borrow transaction and shown on its own line.
          </ListItem>
          <ListItem>
            <Strong>Swap:</Strong> a 0.20% Jupiter platform fee in the output
            token.
          </ListItem>
          <ListItem>
            <Strong>Kamino referrer:</Strong> a share Kamino pays referrers from
            its own interest (0 today).
          </ListItem>
        </List>
        <P>
          Fees go to a Squads v4 multisig vault. With no treasury configured,
          every Cantle fee is off. See{" "}
          <TextLink href="/docs/fees">Fees</TextLink>.
        </P>

        <H2>6. $CANTLE and buybacks</H2>
        <P>
          $CANTLE has a fixed supply of 1,000,000,000 and launches on 4 November
          2026 in a Meteora DAMM v2 pool with a 2% fee, with no presale. The
          team holds 5%, vested linearly over six months with no cliff. Each
          Monday, half of the previous week&apos;s fee revenue buys $CANTLE on
          the open market from the multisig; half of the tokens bought are
          burned and half fund the Streamflow staking reward pool. Every
          transaction is published on the{" "}
          <TextLink href="/cantle">$CANTLE page</TextLink>. The rule can change
          with a week&apos;s notice and buybacks may pause. $CANTLE gives no
          claim on Cantle&apos;s revenue or assets.
        </P>

        <H2>7. Points</H2>
        <P>
          Points are credited only from confirmed transactions the server
          re-reads from chain: the wallet must have signed, every top-level
          instruction must be on an allowlist, and the amounts come from the
          venue side of the transaction. Lending and staking points vest for 7
          days and settle against the wallet&apos;s live positions, with supply
          and debt netted inside correlated asset groups. Points do not convert
          into $CANTLE.
        </P>

        <H2>8. Compliance</H2>
        <P>
          The app blocks sanctioned and occupied regions, hides and refuses
          xStocks for the US (with its territories), Canada, the UK and
          Australia, screens every wallet before building, and asks for Terms
          acceptance before the first transaction. See{" "}
          <TextLink href="/docs/compliance">Compliance</TextLink>.
        </P>

        <H2>9. Risks</H2>
        <P>
          Borrowing can lead to liquidation. Oracle prices pause outside market
          hours and can lag. Rates are variable. Venue smart-contract risk,
          issuer risk, withdrawal delays at high utilisation, swap slippage,
          token price risk and Solana network risk all apply. The full statement
          is the <TextLink href="/risk">Risk Disclosures</TextLink> page.
        </P>

        <H2>10. What Cantle is not</H2>
        <List>
          <ListItem>
            Not a lender, stablecoin issuer, custodian or broker.
          </ListItem>
          <ListItem>
            It never moves or refinances a position between venues on its own.
          </ListItem>
          <ListItem>
            No perps, EVM chains, leverage strategies, alerts or news.
          </ListItem>
          <ListItem>
            No yield, rate or fee figure here is a promise; live values come
            from the venues.
          </ListItem>
        </List>

        <H2>11. References</H2>
        <List>
          {REFERENCES.map((r) => (
            <ListItem key={r.href}>
              <a
                href={r.href}
                target="_blank"
                rel="noreferrer"
                className="rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {r.label}
              </a>
            </ListItem>
          ))}
        </List>
      </Prose>
    </DocsShell>
  )
}
