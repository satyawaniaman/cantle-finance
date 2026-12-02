import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import {
  Callout,
  Def,
  H2,
  List,
  ListItem,
  P,
  Strong,
} from "@/components/marketing/prose"
import { DocsArticle } from "@/components/marketing/docs/docs-article"
import { TextLink } from "@/components/marketing/text-link"
import { FAQ_ITEMS } from "@/content/faq"

// The Resources group: fees, token, buybacks, security, compliance, risk
// overview, glossary, and the FAQ (one registry with content/faq.ts).

const NO_ADVICE = "Not investment advice. No promise of returns."

export function FeesPage() {
  return (
    <DocsArticle
      active="fees"
      title="Fees"
      lead="Every fee is a separate line in the preview, with its amount, before you sign. Cantle charges two small fees; the venues and the network charge their own."
    >
      <H2>Cantle fees</H2>
      <List>
        <ListItem>
          <Strong>Origination fee on borrows: 0.10%</Strong> at launch, of the
          amount you borrow, in the borrowed token. It is taken from the
          borrowed amount in the same transaction, so you receive the borrow
          minus the fee and your debt is the full borrow. Shown as its own line
          next to the net amount you receive.
        </ListItem>
        <ListItem>
          <Strong>Pool swap fee: 0.20%</Strong> at launch, a Jupiter platform
          fee in the direction-aware fee mint: the input cash token for stock
          buys and the output cash token for stock sells. It is part of the
          quote, so the preview accounts for it. RFQ-managed stock orders
          currently carry no Cantle platform fee; any Jupiter venue fee is
          listed separately and is not Cantle revenue.
        </ListItem>
        <ListItem>
          <Strong>Kamino referrer share.</Strong> Kamino can pay a referrer a
          share of the interest it earns; that share is Kamino&apos;s, not an
          extra charge to you. It is 0 on both markets today.
        </ListItem>
      </List>
      <P>
        Deposits, withdrawals, repayments and staking carry no Cantle fee. If
        Cantle&apos;s fee account for a token does not exist, that fee is
        skipped, and the preview shows no line for it.
      </P>

      <H2>Venue fees</H2>
      <P>
        Kamino and Jupiter Lend set their own borrow rates, borrow fees and
        liquidation penalties; Jupiter&apos;s router prices the swap route;
        Streamflow keeps a share of staking rewards when you claim. Where a
        venue fee applies to your transaction, the preview lists it.
      </P>

      <H2>Network fees</H2>
      <P>
        Solana charges a signature fee, and every Cantle transaction carries a
        priority fee (capped) so it lands promptly. Opening a new account can
        cost refundable rent. The preview lists the network fee and any rent.
      </P>
    </DocsArticle>
  )
}

export function TokenPage() {
  return (
    <DocsArticle
      active="token"
      title="Token"
      lead="$CANTLE launches on 22 December 2026 on Meteora DAMM v2. No presale, no private round."
    >
      <H2>Launch</H2>
      <List>
        <ListItem>
          <Strong>Supply:</Strong> 1,000,000,000 $CANTLE, fixed. The mint
          authority is revoked after launch.
        </ListItem>
        <ListItem>
          <Strong>Venue:</Strong> a Meteora DAMM v2 pool with a 2% trading fee.
          Anyone can buy from the moment trading opens.
        </ListItem>
        <ListItem>
          <Strong>Team:</Strong> 5% of supply, vested linearly over 6 months
          with no cliff, on Streamflow.
        </ListItem>
        <ListItem>
          <Strong>No presale:</Strong> nothing is sold before launch.
        </ListItem>
      </List>

      <H2>How fees reach the token</H2>
      <P>
        Cantle&apos;s fees go to a Squads multisig treasury. Each week, half of
        that week&apos;s fee revenue buys $CANTLE on the open market. Half of
        what is bought is burned, and half goes to the staking reward pool for
        people who stake $CANTLE. See{" "}
        <TextLink href="/docs/buybacks">Buybacks</TextLink> and{" "}
        <TextLink href="/cantle">$CANTLE</TextLink> for the published
        transactions.
      </P>

      <H2>Points</H2>
      <P>
        Points, including waitlist points, do not convert into $CANTLE, and no
        conversion is published. Points are not a claim on the token.
      </P>

      <Callout variant="warning">
        {NO_ADVICE} $CANTLE gives no claim on Cantle&apos;s revenue or assets.
        Buybacks are discretionary and may pause. Nothing on this site is an
        offer to sell, or a solicitation to buy, any token or security. The
        contract address is announced only on this site and Cantle&apos;s
        official X and Telegram.
      </Callout>
    </DocsArticle>
  )
}

export function BuybacksPage() {
  return (
    <DocsArticle
      active="buybacks"
      title="Buybacks"
      lead="A weekly buyback of $CANTLE from fee revenue, executed from the Squads treasury and published on chain."
    >
      <H2>The rule</H2>
      <List>
        <ListItem>
          <Strong>When:</Strong> every Monday at 14:00 UTC, for the previous
          Monday to Sunday.
        </ListItem>
        <ListItem>
          <Strong>Budget:</Strong> 50% of the week&apos;s Cantle fee revenue
          (origination fees, swap fees and any Kamino referrer fees), in USDC.
          The rest pays for operations.
        </ListItem>
        <ListItem>
          <Strong>How:</Strong> the multisig proposes and executes a Jupiter
          swap USDC → $CANTLE, with at most 1% slippage, in tranches of at most
          0.5% price impact.
        </ListItem>
        <ListItem>
          <Strong>Use:</Strong> 50% of the $CANTLE bought is burned; 50% funds
          the Streamflow staking reward pool.
        </ListItem>
      </List>

      <H2>Where to check</H2>
      <P>
        Every swap, burn and reward-funding signature is added to the{" "}
        <TextLink href="/cantle">$CANTLE page</TextLink>, and a public check
        script verifies each entry against the chain. The page also shows the
        fee revenue the treasury received, read from chain.
      </P>
      <P>
        The percentages and cadence can change with one week&apos;s notice on
        the blog. Buybacks may pause.
      </P>

      <Callout variant="warning">{NO_ADVICE}</Callout>
    </DocsArticle>
  )
}

export function SecurityDocsPage() {
  return (
    <DocsArticle
      active="security"
      title="Security"
      lead="Cantle writes no smart contracts and never holds funds or keys. The programs that hold your positions are Kamino's, Jupiter's and Streamflow's."
    >
      <List>
        <ListItem>
          The server builds unsigned transactions; your wallet signs every one.
        </ListItem>
        <ListItem>
          Before the wallet opens, the app checks the fee payer is your wallet,
          and the transaction is simulated on mainnet.
        </ListItem>
        <ListItem>
          Fees go to a Squads multisig vault, not a single key.
        </ListItem>
        <ListItem>
          Positions are native on the venue: you can manage them on the
          venue&apos;s own app without Cantle.
        </ListItem>
      </List>
      <P>
        Venue audits, Cantle&apos;s public addresses, and how to report a
        vulnerability are on the <TextLink href="/security">Security</TextLink>{" "}
        page.
      </P>
    </DocsArticle>
  )
}

export function CompliancePage() {
  return (
    <DocsArticle
      active="compliance"
      title="Compliance & restricted regions"
      lead="Who can use Cantle, what is screened, and what you agree to before your first transaction."
    >
      <H2>Blocked regions</H2>
      <P>
        Cantle is not available in Cuba, Iran, North Korea, Syria, Russia,
        Belarus, or the occupied regions of Ukraine (Crimea, Sevastopol, Donetsk
        and Luhansk).
      </P>

      <H2>Tokenized-stock issuers</H2>
      <P>
        Issuers publish their own eligibility, offering and redemption rules.
        Those issuer rules are shown as information; Cantle does not add issuer
        or geographic blocking to secondary-market stock swaps or lending. The
        whole-app sanctions block, wallet screening, terms gate and rate limits
        still apply.
      </P>

      <H2>Screening and terms</H2>
      <P>
        Every wallet is screened against sanctions lists before a transaction is
        built. Before your first transaction you accept the{" "}
        <TextLink href="/terms">Terms</TextLink> and confirm you are not in a
        blocked region; a new version of the Terms asks again.
      </P>
    </DocsArticle>
  )
}

export function RisksPage() {
  return (
    <DocsArticle
      active="risks"
      title="Risk overview"
      lead="The short version of what can go wrong. The full list is the Risk Disclosures page."
    >
      <List>
        <ListItem>
          <Strong>Liquidation.</Strong> If your health factor falls to 1.00, the
          venue sells collateral to repay debt, with a penalty.
        </ListItem>
        <ListItem>
          <Strong>Oracle and price risk.</Strong> Tokenized-stock prices pause
          outside market hours; oracles can lag real moves.
        </ListItem>
        <ListItem>
          <Strong>Smart-contract risk.</Strong> Positions live in third-party
          programs: their contracts, their bugs.
        </ListItem>
        <ListItem>
          <Strong>Rates.</Strong> Borrow and deposit APYs move with utilisation.
        </ListItem>
        <ListItem>
          <Strong>Swaps.</Strong> Prices move; larger swaps face more price
          impact.
        </ListItem>
        <ListItem>
          <Strong>Liquidity.</Strong> When most of a pool is lent out,
          withdrawals can wait.
        </ListItem>
        <ListItem>
          <Strong>Issuer and regulatory risk.</Strong> Tokenized stocks are
          issued by third parties; backing, redemption and availability can
          change by issuer.
        </ListItem>
        <ListItem>
          <Strong>Token risk.</Strong> $CANTLE can lose all of its value.
          Buybacks may pause.
        </ListItem>
      </List>
      <P>
        The complete list: <TextLink href="/risk">Risk Disclosures</TextLink>.
      </P>
    </DocsArticle>
  )
}

export function GlossaryPage() {
  return (
    <DocsArticle
      active="glossary"
      title="Glossary"
      lead="The words Cantle uses, defined plainly."
    >
      <dl className="flex flex-col gap-4">
        <Def term="LTV (loan-to-value)">
          The share of your collateral&apos;s value you have borrowed, or may
          borrow at most.
        </Def>
        <Def term="Liquidation threshold">
          The LTV at which a venue starts selling collateral to repay debt.
          Always above max LTV.
        </Def>
        <Def term="Health factor">
          Weighted collateral at the liquidation threshold divided by weighted
          debt. Below 1.00 the position can be liquidated.
        </Def>
        <Def term="Borrow weight">
          A multiplier a venue applies to some debts (above 1 for riskier
          assets), so they use more of your borrow limit.
        </Def>
        <Def term="APY vs nominal rate">
          APY includes compounding; a nominal rate does not. Jupiter Lend quotes
          nominal rates, Kamino quotes APY; Cantle converts nominal to APY (e^r
          − 1) so every figure is on one basis.
        </Def>
        <Def term="Utilisation">
          The share of a pool already lent out. High utilisation raises rates
          and can delay withdrawals.
        </Def>
        <Def term="Oracle">
          The price feed a venue reads. A stale oracle means Cantle will not
          build against that market.
        </Def>
        <Def term="Tokenized stock">
          A third-party token tracking a share, ETF or other real-world asset.
          Cantle supports multiple issuers and treats each issuer&apos;s token
          as a distinct variant.
        </Def>
        <Def term="Real shares">
          The share quantity represented by a token balance after applying the
          issuer&apos;s multiplier.
        </Def>
        <Def term="Venue">
          A third-party protocol Cantle builds transactions for: Kamino, Jupiter
          Lend, Jupiter Swap, Streamflow. Cantle is never a venue.
        </Def>
      </dl>
    </DocsArticle>
  )
}

export function FaqPage() {
  return (
    <DocsArticle
      active="faq"
      title="FAQ"
      lead="Short answers to the common questions."
    >
      <Accordion className="w-full">
        {FAQ_ITEMS.map((item, index) => (
          <AccordionItem key={item.q} value={`q-${index}`}>
            <AccordionTrigger className="text-base">{item.q}</AccordionTrigger>
            <AccordionContent>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {item.a}
                {item.link ? (
                  <>
                    {" "}
                    <TextLink href={item.link.href}>{item.link.label}</TextLink>
                    .
                  </>
                ) : null}
              </p>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </DocsArticle>
  )
}
