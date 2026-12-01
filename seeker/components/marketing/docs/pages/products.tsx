import {
  Callout,
  H2,
  List,
  ListItem,
  P,
  Strong,
} from "@/components/marketing/prose"
import { DocsArticle } from "@/components/marketing/docs/docs-article"
import { TextLink } from "@/components/marketing/text-link"

// The "Using Cantle" group: the Dashboard and lending, borrowing and
// health, swap, rewards, and $CANTLE staking.

export function DashboardPage() {
  return (
    <DocsArticle
      active="dashboard"
      title="Dashboard & lending"
      lead="One table per pool: Kamino xStocks, Kamino Main and Jupiter Lend, with deposits, borrows, max LTV, and deposit and borrow APY on one basis."
    >
      <H2>Reading the table</H2>
      <P>
        Pick a pool tab. Each row is an asset in that pool: its price, total
        deposits and borrows (token amount with USD below), max LTV and borrow
        weight, and the deposit and borrow APY. Every header sorts. A dimmed
        figure means a cap was hit; its tooltip says which.
      </P>
      <H2>Depositing and withdrawing</H2>
      <List>
        <ListItem>Open a row and choose Deposit or Withdraw.</ListItem>
        <ListItem>
          Enter an amount (Max uses your full balance, keeping a little SOL for
          fees when you deposit SOL).
        </ListItem>
        <ListItem>
          The preview shows each fee on its own line, your health factor before
          and after, and the liquidation price.
        </ListItem>
        <ListItem>
          Review builds and simulates the transaction; you sign in your wallet.
        </ListItem>
      </List>
      <P>
        Your positions, health factor and wallet balances are in the account
        panel on the right. Positions on reserves Cantle does not list are shown
        read-only and still count in your health factor.
      </P>
    </DocsArticle>
  )
}

export function BorrowingPage() {
  return (
    <DocsArticle
      active="borrowing"
      title="Borrowing & health"
      lead="Borrow against your deposits on the venue you pick. Cantle shows the health factor after the borrow before you sign."
    >
      <H2>How a borrow works</H2>
      <List>
        <ListItem>
          On Kamino, deposits in a market back borrows in the same market. On
          Jupiter Lend, each vault takes one collateral and lends USDC.
        </ListItem>
        <ListItem>
          You can deposit and borrow in one step, or repay and withdraw in one
          step. If the pair does not fit in one Solana transaction, Cantle
          splits it into two you sign in turn.
        </ListItem>
        <ListItem>
          The 0.10% origination fee comes out of the amount you borrow. The
          preview shows the borrow, the fee and what you receive.
        </ListItem>
      </List>
      <H2>Health factor</H2>
      <P>
        The health factor is your collateral, weighted by each asset&apos;s
        liquidation threshold, divided by your debt, weighted by its borrow
        weight. At 1.00 the position can be liquidated. Cantle labels it
        Healthy, Watch or At risk, always with the number. See{" "}
        <TextLink href="/docs/health-liquidation">
          Health & liquidation
        </TextLink>
        .
      </P>
      <Callout>
        Cantle never moves or refinances a position between venues on its own.
        You pick the venue every time.
      </Callout>
    </DocsArticle>
  )
}

export function SwapPage() {
  return (
    <DocsArticle
      active="swap"
      title="Swap"
      lead="Swap Solana tokens and buy xStocks through Jupiter's router, with the route, minimum received and every fee shown before you sign."
    >
      <List>
        <ListItem>
          Pick the token you pay with and the one you receive.
        </ListItem>
        <ListItem>
          The quote refreshes every 15 seconds. Slippage is 0.5% by default and
          can be set up to 3%.
        </ListItem>
        <ListItem>
          A 0.20% Cantle platform fee is included in the quote, in the token you
          receive. A price impact above 1% is flagged.
        </ListItem>
        <ListItem>
          Review re-quotes on the server, builds the transaction and simulates
          it. You sign in your wallet.
        </ListItem>
      </List>
      <P>
        xStocks are not offered in restricted regions (see{" "}
        <TextLink href="/docs/compliance">Compliance</TextLink>).
      </P>
    </DocsArticle>
  )
}

export function RewardsDocsPage() {
  return (
    <DocsArticle
      active="rewards"
      title="Rewards & points"
      lead="Points for lending, borrowing, swapping and staking on Cantle, credited only from confirmed transactions the server verifies."
    >
      <H2>How to earn</H2>
      <List>
        <ListItem>
          <Strong>Deposit:</Strong> 1 point per $ held.
        </ListItem>
        <ListItem>
          <Strong>Borrow:</Strong> 2 points per $ borrowed.
        </ListItem>
        <ListItem>
          <Strong>Swap:</Strong> 0.1 point per $ swapped, up to 1,000 points a
          day.
        </ListItem>
        <ListItem>
          <Strong>Stake $CANTLE:</Strong> 1 point per $ staked.
        </ListItem>
        <ListItem>
          <Strong>Referrals:</Strong> 10% of the points your referees earn.
        </ListItem>
      </List>
      <H2>Vesting and netting</H2>
      <P>
        Lending and staking points stay pending for 7 days and then settle
        against what you still hold. Supply and debt in the same asset group
        (stablecoins as one group, SOL and its liquid staking tokens as one
        group) are netted before points settle, so a loop inside one group does
        not multiply points.
      </P>
      <Callout>
        Points are not a claim on $CANTLE or any other token, and no conversion
        is published.
      </Callout>
    </DocsArticle>
  )
}

export function StakingPage() {
  return (
    <DocsArticle
      active="staking"
      title="$CANTLE & staking"
      lead="Stake $CANTLE in a Streamflow pool to share the reward pool that weekly buybacks fund."
    >
      <List>
        <ListItem>
          Choose an amount and a lock between the pool&apos;s minimum and
          maximum duration. Longer locks earn a larger share.
        </ListItem>
        <ListItem>
          Claim rewards at any time; unstake after the lock ends.
        </ListItem>
        <ListItem>
          Streamflow keeps a share of claimed rewards; the staking card shows
          it.
        </ListItem>
      </List>
      <P>
        Staking opens after the token launches. See{" "}
        <TextLink href="/docs/token">Token</TextLink> and{" "}
        <TextLink href="/docs/buybacks">Buybacks</TextLink>.
      </P>
      <Callout variant="warning">
        Not investment advice. No promise of returns. Rewards depend on
        discretionary buybacks, which may pause.
      </Callout>
    </DocsArticle>
  )
}
