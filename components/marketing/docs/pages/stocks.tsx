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
} from "@/components/marketing/prose"
import { DocsArticle } from "@/components/marketing/docs/docs-article"
import { TextLink } from "@/components/marketing/text-link"
import { ISSUERS } from "@/lib/stocks/issuers"

export function TokenizedStocksPage() {
  return (
    <DocsArticle
      active="tokenized-stocks"
      title="Tokenized stocks and issuers"
      lead="Cantle tracks tokenized versions of real-world stocks and ETFs from multiple issuers. Every executable token is a verified Solana variant from the registry."
    >
      <Callout variant="warning">
        Tokenized stocks are crypto tokens issued by third parties. They do not
        give you direct share ownership, voting rights, or a claim against the
        issuer through Cantle. Issuer redemption and eligibility rules are the
        issuer&apos;s own.
      </Callout>

      <H2>The multi-issuer model</H2>
      <P>
        One real-world asset can have several token variants. For example, the
        same stock can exist as an xStocks token, an Ondo token, and a Backpack
        token. These are separate Solana mints with separate liquidity, backing,
        fees, multipliers and issuer terms.
      </P>
      <Table>
        <THead>
          <TR>
            <TH>Issuer</TH>
            <TH>What Cantle shows</TH>
          </TR>
        </THead>
        <TBody>
          {ISSUERS.filter((issuer) => issuer.id !== "robinhood").map(
            (issuer) => (
              <TR key={issuer.id}>
                <TD className="font-medium">{issuer.name}</TD>
                <TD>
                  {issuer.short} tokens, issuer information, and executable
                  Solana variants where the registry verifies them.
                </TD>
              </TR>
            )
          )}
        </TBody>
      </Table>
      <P>
        The <TextLink href="/issuers">issuer directory</TextLink> links to the
        issuer&apos;s own eligibility, backing and redemption disclosures.
        Cantle does not block secondary-market stock swaps or lending by issuer
        or geography beyond the whole-app sanctions and compliance rules.
      </P>

      <H2>Real assets, variants and real shares</H2>
      <P>
        Cantle separates the real-world asset from each token that tracks it:
      </P>
      <List>
        <ListItem>
          <Strong>The real asset</Strong> is the stock or ETF, with its ticker,
          name, ISIN where available, market session and reference price.
        </ListItem>
        <ListItem>
          <Strong>A token variant</Strong> is one issuer&apos;s Solana token for
          that asset. It has its own mint, symbol, decimals, price, liquidity
          and verification state.
        </ListItem>
        <ListItem>
          <Strong>Real shares</Strong> convert a token balance into the
          underlying share quantity using that issuer&apos;s multiplier.
        </ListItem>
      </List>
      <P>
        Decimals are issuer-specific: xStocks and Shift use 8, Ondo uses 9, and
        Backpack uses 6. Cantle reads the mint and decimals from the registry
        instead of assuming one format.
      </P>

      <H2>Multipliers and corporate actions</H2>
      <P>
        Issuers can use a multiplier to represent splits, reverse splits or
        other corporate-action adjustments. A multiplier of 1 means one token
        represents one share unit; another multiplier scales the real-share
        amount. Multiplier changes can have a future effective timestamp, so
        Cantle uses the multiplier that applies at the relevant time rather than
        only the latest value.
      </P>

      <H2>Verified-only execution</H2>
      <P>
        Registry data can contain display rows that are not tradable. Cantle
        marks variants unverified when their mint, backing data, issuer source
        or liquidity checks do not pass. Only verified executable variants are
        offered for swaps. Missing or stale market data is shown as a dash, not
        filled in with a fake zero or stale fallback presented as fresh.
      </P>

      <H2>Solana-only execution</H2>
      <P>
        Cantle executes stock trades only for verified Solana token variants.
        The registry format can represent rows on other chains when they are
        listed, but the committed launch registry is Solana-only. A row on
        another chain is informational until Cantle adds execution support for
        that chain.
      </P>

      <H2>Trading, liquidity and lending are separate</H2>
      <P>
        A token can be visible in the catalog without being liquid enough to
        trade, and trading support does not mean it is accepted as lending
        collateral. Lending collateral support is determined separately by the
        Kamino or Jupiter market. Quotes can disappear when liquidity is thin,
        when the stock market is closed, or when an issuer or venue pauses a
        token.
      </P>

      <H3>Where to look</H3>
      <List>
        <ListItem>
          <TextLink href="/stocks">Stocks</TextLink> — the multi-issuer catalog.
        </ListItem>
        <ListItem>
          <TextLink href="/issuers">Issuers</TextLink> — issuer terms,
          eligibility and redemption information.
        </ListItem>
        <ListItem>
          <TextLink href="/docs/swap">Swap</TextLink> — how quotes, routes and
          fees are presented before signing.
        </ListItem>
      </List>
    </DocsArticle>
  )
}
