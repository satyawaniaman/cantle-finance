import { Callout, H2, List, ListItem, P } from "@/components/marketing/prose"
import { DocsArticle } from "@/components/marketing/docs/docs-article"
import { TextLink } from "@/components/marketing/text-link"

// The "Using Cantle" group: the Dashboard and lending, borrowing and
// health, swap, and $CANTLE staking.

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
      lead="Swap Solana tokens and trade verified tokenized-stock variants through Jupiter, with the route, minimum received and every fee shown before you sign."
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
          Pool swaps include a 0.20% Cantle platform fee in the direction-aware
          cash mint: input for stock buys and output for stock sells.
          RFQ-managed stock orders currently carry no Cantle platform fee; any
          Jupiter venue fee is a separate line and is not Cantle revenue. A
          price impact above 1% is flagged.
        </ListItem>
        <ListItem>
          Review re-quotes on the server, builds the transaction and simulates
          it. You sign in your wallet.
        </ListItem>
      </List>
      <P>
        Stock trades use verified Solana token variants from the multi-issuer
        registry. Issuer eligibility and redemption information is disclosed,
        but Cantle does not add issuer or geographic blocking to
        secondary-market swaps beyond the whole-app compliance rules (see{" "}
        <TextLink href="/docs/compliance">Compliance</TextLink>).
      </P>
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
