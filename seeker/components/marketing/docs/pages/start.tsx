import { COMPANY, SOCIALS } from "@/components/marketing/company"
import {
  Callout,
  H2,
  H3,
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
  Step,
  Steps,
} from "@/components/marketing/prose"
import { DocsArticle } from "@/components/marketing/docs/docs-article"
import { NavLink } from "@/components/marketing/nav-link"
import { TextLink } from "@/components/marketing/text-link"
import { PRODUCTS } from "@/content/products"
import { JUPITER_EARN_TOKENS } from "@/lib/jupiter/earn-tokens"
import { isKaminoOnly, XSTOCK_CATEGORIES, XSTOCKS } from "@/lib/jupiter/xstocks"
import { KAMINO_MAIN_RESERVES } from "@/lib/kamino/reserves"

// Start here group: Overview, Quickstart, Supported assets & venues.

const LINK =
  "rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"

export function OverviewPage() {
  return (
    <DocsArticle
      active="overview"
      title="Cantle docs"
      lead="Cantle is a non-custodial Solana lending app. Lend and borrow on Kamino and Jupiter Lend, swap through Jupiter, and stake $CANTLE, all from one screen."
    >
      <P>
        Cantle writes no smart contracts. Every position stays native on the
        venue that holds it, and every transaction is built for the venue you
        pick and signed in your own wallet.
      </P>

      <H2>What you can do</H2>
      <div className="grid gap-3 sm:grid-cols-2">
        {PRODUCTS.map((p) => (
          <NavLink
            key={p.id}
            href={p.docsHref}
            className="flex flex-col gap-1 rounded-xl border border-border bg-card p-4 text-foreground transition-colors hover:border-primary/40"
          >
            <span className="text-sm font-medium">{p.name}</span>
            <span className="text-sm leading-relaxed text-muted-foreground">
              {p.tagline}
            </span>
          </NavLink>
        ))}
      </div>

      <H2>Start here</H2>
      <Table>
        <THead>
          <TR>
            <TH>If you want to…</TH>
            <TH>Read</TH>
          </TR>
        </THead>
        <TBody>
          <TR>
            <TD>Make your first deposit or borrow</TD>
            <TD>
              <TextLink href="/docs/quickstart">Quickstart</TextLink>
            </TD>
          </TR>
          <TR>
            <TD>Understand health and liquidation</TD>
            <TD>
              <TextLink href="/docs/health-liquidation">
                Health &amp; liquidation
              </TextLink>
            </TD>
          </TR>
          <TR>
            <TD>See every fee</TD>
            <TD>
              <TextLink href="/docs/fees">Fees</TextLink>
            </TD>
          </TR>
          <TR>
            <TD>Learn how $CANTLE and buybacks work</TD>
            <TD>
              <TextLink href="/docs/token">Token</TextLink>,{" "}
              <TextLink href="/docs/buybacks">Buybacks</TextLink>
            </TD>
          </TR>
          <TR>
            <TD>Understand the risks</TD>
            <TD>
              <TextLink href="/docs/risks">Risk overview</TextLink>,{" "}
              <TextLink href="/risk">Risk Disclosures</TextLink>
            </TD>
          </TR>
          <TR>
            <TD>Read the full design</TD>
            <TD>
              <TextLink href="/whitepaper">Whitepaper</TextLink>
            </TD>
          </TR>
        </TBody>
      </Table>

      <H2>Elsewhere</H2>
      <List>
        <ListItem>
          {SOCIALS.map((s, i) => (
            <span key={s.href}>
              {i > 0 && " · "}
              <a
                href={s.href}
                target="_blank"
                rel="noreferrer"
                className={LINK}
              >
                {s.label}
              </a>
            </span>
          ))}{" "}
          — announcements and updates.
        </ListItem>
        <ListItem>
          Questions:{" "}
          <a href={`mailto:${COMPANY.contactEmail}`} className={LINK}>
            {COMPANY.contactEmail}
          </a>
        </ListItem>
      </List>

      <Callout>
        Nothing in the docs is investment advice, an offer, or a solicitation.
        Venue rates and limits change constantly; the preview at signing time is
        what governs.
      </Callout>
    </DocsArticle>
  )
}

export function QuickstartPage() {
  return (
    <DocsArticle
      active="quickstart"
      title="Quickstart"
      lead="From a connected wallet to a signed transaction in five steps."
    >
      <Steps>
        <Step n={1} title="Connect a wallet">
          Use Connect wallet in the top bar. Cantle reads your balances and
          positions; nothing moves on connection.
        </Step>
        <Step n={2} title="Pick a pool and an asset">
          On the Dashboard, choose Kamino xStocks, Kamino Main or Jupiter Lend,
          then open an asset row.
        </Step>
        <Step n={3} title="Choose an action and an amount">
          Deposit, withdraw, borrow or repay. The preview shows each fee, your
          health factor before and after, and the liquidation price.
        </Step>
        <Step n={4} title="Accept the terms once">
          Before your first transaction you accept the Terms and confirm you are
          not in a restricted region.
        </Step>
        <Step n={5} title="Review and sign">
          Review builds and simulates the transaction on the venue you picked.
          Your wallet signs it, and the account panel updates when it confirms.
        </Step>
      </Steps>

      <Callout variant="warning">
        Do not borrow at the maximum. The gap between your borrow and the
        liquidation threshold is your buffer against a price drop. See{" "}
        <TextLink href="/docs/health-liquidation">
          Health &amp; liquidation
        </TextLink>
        .
      </Callout>
    </DocsArticle>
  )
}

export function SupportedAssetsPage() {
  return (
    <DocsArticle
      active="supported-assets"
      title="Supported assets & venues"
      lead="Two lending venues in three pools, multi-issuer tokenized-stock trading through Jupiter, and Streamflow for $CANTLE staking."
    >
      <H2>Venues</H2>
      <Table>
        <THead>
          <TR>
            <TH>Venue</TH>
            <TH>Used for</TH>
          </TR>
        </THead>
        <TBody>
          <TR>
            <TD className="font-medium">Kamino Lend</TD>
            <TD>
              The xStocks market and the Main market: deposit, withdraw, borrow,
              repay.
            </TD>
          </TR>
          <TR>
            <TD className="font-medium">Jupiter Lend</TD>
            <TD>
              xStock borrow vaults (USDC debt) and Earn (
              {JUPITER_EARN_TOKENS.map((t) => t.symbol).join(", ")}).
            </TD>
          </TR>
          <TR>
            <TD className="font-medium">Jupiter Swap</TD>
            <TD>Swaps, including verified tokenized-stock variants.</TD>
          </TR>
          <TR>
            <TD className="font-medium">Streamflow</TD>
            <TD>$CANTLE staking.</TD>
          </TR>
        </TBody>
      </Table>

      <H2>Kamino Main market</H2>
      <P>{KAMINO_MAIN_RESERVES.map((r) => r.symbol).join(", ")}.</P>

      <H2>Tokenized stocks</H2>
      <P>
        Cantle tracks tokenized stocks and ETFs from multiple issuers. One
        real-world asset can have separate xStocks, Ondo and Backpack variants,
        each with its own mint, decimals, liquidity and issuer terms. Only
        verified executable Solana variants are offered for trading. See{" "}
        <TextLink href="/docs/tokenized-stocks">
          Tokenized stocks and issuers
        </TextLink>
        .
      </P>
      <P>
        The lending collateral list below is xStocks-specific ({XSTOCKS.length}{" "}
        tokens at launch); trading support and lending collateral support are
        separate.
      </P>
      {XSTOCK_CATEGORIES.map((cat) => {
        const group = XSTOCKS.filter((x) => x.category === cat.id)
        if (group.length === 0) return null
        return (
          <div key={cat.id}>
            <H3>{cat.label}</H3>
            <ul className="flex flex-wrap gap-2">
              {group.map((x) => (
                <li
                  key={x.mint}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-sm"
                >
                  <span className="font-mono tabular-nums">{x.symbol}</span>
                  {isKaminoOnly(x) ? (
                    <span className="text-xs text-muted-foreground">
                      Kamino only
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        )
      })}
      <P>
        Rows tagged <Strong>Kamino only</Strong> have no Jupiter Lend vault.
      </P>
    </DocsArticle>
  )
}
