import {
  Callout,
  CodeBlock,
  H2,
  List,
  ListItem,
  P,
  Strong,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from "@/components/marketing/prose"
import { DocsArticle } from "@/components/marketing/docs/docs-article"
import { PROTOCOL_LABELS } from "@/components/marketing/protocols"

// The How-it-works group: rate basis, market hours, health, and
// the non-custodial model — the mechanical pages behind the products.

export function RateBasisPage() {
  return (
    <DocsArticle
      active="rate-basis"
      title="Rates on one basis"
      lead="Kamino quotes an APY. Jupiter Lend quotes a nominal rate in basis points. Comparing them raw would compare two different quantities."
    >
      <H2>The mismatch</H2>
      <P>
        {PROTOCOL_LABELS.kamino}&apos;s borrow rate is an APY — a yearly figure
        with compounding inside it. {PROTOCOL_LABELS.jupiter}&apos;s is a
        nominal rate expressed in basis points — compounding excluded. A nominal
        number is systematically lower than the APY it compounds to, so ranking
        raw figures would make {PROTOCOL_LABELS.jupiter} look cheaper than it
        is.
      </P>

      <H2>The conversion</H2>
      <P>
        Cantle converts {PROTOCOL_LABELS.jupiter}&apos;s nominal rate to APY
        before it is displayed or ranked:
      </P>
      <CodeBlock>{"APY = e^r − 1   (r = nominal rate)"}</CodeBlock>
      <P>
        {PROTOCOL_LABELS.kamino}&apos;s borrow APY is used as-is. After the
        conversion every number in the app is an APY and every comparison is on
        one basis.
      </P>

      <H2>Why it matters</H2>
      <P>
        On the same afternoon the same borrow can show a nominal rate on one
        venue that looks smaller than the other venue&apos;s APY — and cost
        more. A ranking that sorted raw numbers would silently promote the wrong
        market; converting first removes the whole class of error.
      </P>
    </DocsArticle>
  )
}

export function MarketHoursPage() {
  return (
    <DocsArticle
      active="market-hours"
      title="Market hours, pauses & stale prices"
      lead="Tokenized-stock prices only move when the underlying market is open — and venues pause markets around session changes. Cantle treats that as a safety feature."
    >
      <H2>When prices pause</H2>
      <P>
        The equities these tokens track trade on exchange hours. Outside them —
        overnight, weekends, holidays — oracle prices stop updating by design,
        and venues can pause a market around session changes and corporate
        actions.
      </P>

      <H2>The freshness rule</H2>
      <P>
        A market whose oracle hasn&apos;t updated within{" "}
        <Strong>ten minutes</Strong> is stale. Stale and paused markets are
        ineligible for a new action: Cantle shows &quot;Price updating&quot; in
        the row, and it <Strong>will not build a transaction</Strong> against
        one.
      </P>
      <P>
        This is deliberate, not a limitation. Borrowing against a price that
        hasn&apos;t moved in hours is borrowing blind — the collateral&apos;s
        real value may have moved with the news while the oracle stood still.
      </P>

      <H2>What you&apos;ll see</H2>
      <List>
        <ListItem>Markets act normally during market hours.</ListItem>
        <ListItem>
          Outside hours, markets labelled stale or paused with their reason, and
          no borrow path offered until they are fresh again.
        </ListItem>
        <ListItem>
          Existing positions still readable in the account panel — the freeze
          blocks new borrows, not visibility.
        </ListItem>
      </List>
    </DocsArticle>
  )
}

export function HealthLiquidationPage() {
  return (
    <DocsArticle
      active="health-liquidation"
      title="Health & liquidation"
      lead="Every borrow has two numbers that decide when the venue sells your collateral — and a gap between them that is yours to spend or keep."
    >
      <H2>LTV vs liquidation threshold</H2>
      <P>
        <Strong>Max LTV</Strong> is the largest fraction of your
        collateral&apos;s value a market lets you borrow. The{" "}
        <Strong>liquidation threshold</Strong> is the fraction at which the
        venue starts selling your collateral to repay the debt. The threshold is
        always above max LTV — the distance between them is your room to be
        wrong.
      </P>

      <H2>A worked example</H2>
      <P>
        Take a hypothetical market with a <Strong>70% max LTV</Strong> and an{" "}
        <Strong>80% liquidation threshold</Strong>:
      </P>
      <Table>
        <THead>
          <TR>
            <TH>Borrowed (as % of collateral)</TH>
            <TH>State</TH>
          </TR>
        </THead>
        <TBody>
          <TR>
            <TD>40%</TD>
            <TD>Comfortable — a large drop is absorbed before liquidation.</TD>
          </TR>
          <TR>
            <TD>70%</TD>
            <TD>At the maximum — every point of buffer already spent.</TD>
          </TR>
          <TR>
            <TD>80%+</TD>
            <TD>
              Liquidation territory — the venue sells collateral to repay.
            </TD>
          </TR>
        </TBody>
      </Table>
      <P>
        Two things close the gap over time: the collateral price falling, and
        the debt growing as interest accrues. Health in Portfolio tracks that
        distance continuously on current on-chain values.
      </P>

      <Callout variant="warning">
        Do not borrow at the maximum. Max LTV is a ceiling the venue enforces at
        opening, not a target — taking it leaves zero buffer between you and
        liquidation on the first price drop.
      </Callout>

      <H2>If health deteriorates</H2>
      <P>
        Add collateral or repay from Portfolio — both are normal transactions on
        the venue, signed by you. If the position crosses the threshold anyway,
        liquidation is the venue&apos;s own process with its own penalty; nobody
        calls first.
      </P>
    </DocsArticle>
  )
}

export function NonCustodialPage() {
  return (
    <DocsArticle
      active="non-custodial"
      title="Non-custodial by design"
      lead="Cantle never holds funds, keys or positions. Everything it does is read, rank, build and watch — custody stays exactly where it was."
    >
      <H2>Positions stay native</H2>
      <P>
        A borrow opened through Cantle is a position on the venue you picked —{" "}
        {PROTOCOL_LABELS.kamino} or {PROTOCOL_LABELS.jupiter} — not in a Cantle
        contract or pooled account. The venue&apos;s contracts hold the
        collateral; Cantle holds nothing.
      </P>

      <H2>Every signature is yours</H2>
      <List>
        <ListItem>
          Before any signature is requested, Cantle checks that your wallet —
          not a third party — pays the transaction fee.
        </ListItem>
        <ListItem>
          Every transaction carries a priority fee so it lands promptly.
        </ListItem>
        <ListItem>
          Confirmation is checked against the blockhash&apos;s validity window,
          not a bare signature, so a dropped transaction can&apos;t be mistaken
          for a confirmed one.
        </ListItem>
      </List>

      <H2>Nothing moves on its own</H2>
      <P>
        Cantle never moves or refinances a position between venues — not
        automatically, and not as a convenience. If a better rate appears
        tomorrow, that is information on your screen, not an instruction the
        product acts on. Acting on it stays your decision.
      </P>

      <H2>What Cantle is not</H2>
      <List>
        <ListItem>
          Not a lender, not a stablecoin issuer, not a custodian, not a broker.
        </ListItem>
        <ListItem>
          No router of its own — Buy executes through Jupiter.
        </ListItem>
        <ListItem>No perps, no leverage strategies, no looping.</ListItem>
      </List>
    </DocsArticle>
  )
}
