#!/usr/bin/env bun
// Generates `lib/stocks/registry.data.ts` from the launch catalog and issuer
// official lists. Read-only: HTTP GETs plus batched mint-account RPC reads;
// nothing is signed, simulated, or broadcast. Secret-bearing RPC/API values
// are registered for redaction and never printed.
import { createHash } from "node:crypto"
import { writeFile } from "node:fs/promises"
import { Connection, PublicKey } from "@solana/web3.js"
import bs58 from "bs58"

import { logError, registerSecretStrings } from "@/lib/errors/redact"
import { ISSUERS } from "@/lib/stocks/issuers"
import type {
  AssetKind,
  IssuerId,
  RealAsset,
  TokenVariant,
  VariantReason,
} from "@/lib/stocks/types"
import { XSTOCKS } from "@/lib/jupiter/xstocks"
import { TOKEN_2022_PROGRAM_ID } from "@/lib/solana/constants"

const DATA_API = "https://datapi.jup.ag"
const ONDO_DOC = "https://docs.ondo.finance/partner-docs/tokens"
const ONDO_CSV_FALLBACK =
  "https://www.dropbox.com/scl/fi/qjfxyg748mx0dwi6up86d/EXTERNAL-Ondo-GM-Tokens-Ondo-GM-Tokens.csv?rlkey=n3no1w78wrah3umsl0nr9s77i&dl=1"
const BACKPACK_LIST = "https://backpack.exchange/tokenized-stocks/assets"
const SHIFT_LIST =
  "https://shiftrwa.gitbook.io/shift_education/tokenized-stocks-trade.md"
const XSTOCKS_API = "https://api.xstocks.fi/api/v2/public/assets"
const PUBLIC_RPC = "https://api.mainnet-beta.solana.com"
const OUT = new URL("../lib/stocks/registry.data.ts", import.meta.url)
const CHECK_MODE = process.argv.includes("--check")
const EXPECTED_DECIMALS: Partial<Record<IssuerId, number>> = {
  xstocks: 8,
  ondo: 9,
  backpack: 6,
  shift: 8,
}

registerSecretStrings([
  process.env.SOLANA_RPC_URL,
  process.env.CHECK_RPC_URL,
  process.env.JUPITER_API_KEY,
])

type Rows<T> = T[]

interface RwaVariant {
  mint?: string
  issuer?: string
  executionKind?: string
  tradingStatus?: string
}
interface RwaRow {
  symbol?: string
  name?: string
  assetClass?: string
  icon?: string
  variants?: RwaVariant[]
}
interface StockRow {
  id?: string
  symbol?: string
  decimals?: number
  isVerified?: boolean
  tags?: string[]
  stockData?: { id?: string }
}
interface OfficialEntry {
  mint: string
  symbol?: string
  isin?: string | null
}

interface MintState {
  program: string
  decimals: number
  mintAuthority: string | null
  freezeAuthority: string | null
  scaledAuthority: string | null
  paused: boolean
  fingerprint: string
}

function issuerListSource(issuer: string): string {
  return ISSUERS.find((i) => i.id === issuer)?.listSource ?? ""
}

async function getJson<T>(url: string): Promise<T> {
  const headers: Record<string, string> = {
    accept: "application/json",
    "user-agent": "cantle-registry-sync/1.0",
  }
  if (url.startsWith(DATA_API) && process.env.JUPITER_API_KEY) {
    headers["x-api-key"] = process.env.JUPITER_API_KEY
  }
  const res = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok)
    throw new Error(`GET ${new URL(url).pathname} failed (${res.status})`)
  return (await res.json()) as T
}

async function getText(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "user-agent": "cantle-registry-sync/1.0" },
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok)
    throw new Error(`GET ${new URL(url).pathname} failed (${res.status})`)
  return await res.text()
}

async function fetchRwas(): Promise<RwaRow[]> {
  const rows: RwaRow[] = []
  let offset = 0
  for (let page = 0; page < 20; page++) {
    const body = await getJson<{ rwas?: RwaRow[]; next?: number | null }>(
      `${DATA_API}/v1/rwas?limit=200&offset=${offset}`
    )
    rows.push(...(body.rwas ?? []))
    if (body.next == null) return rows
    offset = body.next
  }
  throw new Error("rwas pagination did not terminate")
}

async function fetchStocks24h(): Promise<StockRow[]> {
  const rows: StockRow[] = []
  let offset = 0
  for (let page = 0; page < 40; page++) {
    const body = await getJson<{ assets?: StockRow[]; next?: number | null }>(
      `${DATA_API}/v2/assets/stocks/24h?limit=100&offset=${offset}`
    )
    rows.push(...(body.assets ?? []))
    if (body.next == null) return rows
    offset = body.next
  }
  throw new Error("stocks24h pagination did not terminate")
}

async function fetchXstocksOfficial(): Promise<Map<string, OfficialEntry>> {
  const out = new Map<string, OfficialEntry>()
  for (let page = 0; page < 20; page++) {
    const body = await getJson<{
      nodes?: {
        symbol?: string
        isin?: string
        underlyingIsin?: string
        deployments?: { network?: string; address?: string }[]
      }[]
      page?: { hasNextPage?: boolean }
    }>(`${XSTOCKS_API}?pageSize=100&page=${page}`)
    for (const row of body.nodes ?? []) {
      const sol = (row.deployments ?? []).find((d) => d.network === "Solana")
      if (sol?.address) {
        out.set(sol.address, {
          mint: sol.address,
          symbol: row.symbol,
          isin: row.underlyingIsin ?? null,
        })
      }
    }
    if (!body.page?.hasNextPage) return out
  }
  throw new Error("xstocks pagination did not terminate")
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ",") {
      row.push(cell)
      cell = ""
    } else if (ch === "\n") {
      row.push(cell.replace(/\r$/, ""))
      rows.push(row)
      row = []
      cell = ""
    } else cell += ch
  }
  if (cell || row.length) {
    row.push(cell.replace(/\r$/, ""))
    rows.push(row)
  }
  return rows
}

async function resolveOndoCsvUrl(): Promise<string> {
  const html = await getText(ONDO_DOC)
  const match = html.match(/https:\/\/www\.dropbox\.com\/scl\/fi\/[^`"\s]+/)
  if (!match) throw new Error("Ondo CSV link not found in official docs")
  const url = new URL(match[0].replaceAll("\\u0026", "&"))
  url.searchParams.delete("e")
  url.searchParams.delete("st")
  url.searchParams.set("dl", "1")
  return url.toString()
}

async function fetchOndoOfficial(): Promise<Map<string, OfficialEntry>> {
  const csvUrl = await resolveOndoCsvUrl().catch(() => ONDO_CSV_FALLBACK)
  const rows = parseCsv(await getText(csvUrl))
  const header = rows[0] ?? []
  const col = (name: string) => header.indexOf(name)
  const mintCol = col("Solana Deployed Address")
  const symbolCol = col("Symbol")
  const isinCol = col("ISIN")
  const out = new Map<string, OfficialEntry>()
  for (const row of rows.slice(1)) {
    const mint = (row[mintCol] ?? "").trim()
    if (!mint) continue
    out.set(mint, {
      mint,
      symbol: row[symbolCol]?.trim(),
      isin: row[isinCol]?.trim() || null,
    })
  }
  return out
}

async function fetchBackpackOfficial(): Promise<Map<string, OfficialEntry>> {
  const html = await getText(BACKPACK_LIST)
  const match = html.match(
    /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/
  )
  if (!match) throw new Error("Backpack __NEXT_DATA__ not found")
  const body = JSON.parse(match[1]) as {
    props?: {
      pageProps?: {
        data?: { securities?: { ticker?: string; mint?: string }[] }
      }
    }
  }
  const rows = body.props?.pageProps?.data?.securities ?? []
  const out = new Map<string, OfficialEntry>()
  for (const row of rows) {
    if (row.mint) out.set(row.mint, { mint: row.mint, symbol: row.ticker })
  }
  return out
}

async function fetchShiftOfficial(): Promise<Map<string, OfficialEntry>> {
  const markdown = await getText(SHIFT_LIST)
  const out = new Map<string, OfficialEntry>()
  for (const line of markdown.split("\n")) {
    if (!line.startsWith("|") || !line.includes("SHFT")) continue
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((c) => c.trim().replace(/\*\*/g, "").replace(/\\&/g, "&"))
    const mint = cells.find((c) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(c))
    const ticker = cells[1]
    if (mint) out.set(mint, { mint, symbol: ticker })
  }
  return out
}

function parseMint(data: Uint8Array, program: string): MintState | null {
  if (data.length < 82) return null
  const key = (start: number, option: number) =>
    new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(
      option,
      true
    ) === 0
      ? null
      : bs58.encode(data.subarray(start, start + 32))
  const mintAuthority = key(4, 0)
  const decimals = data[44]
  const freezeAuthority = key(50, 46)
  let scaledAuthority: string | null = null
  let paused = false

  if (data.length >= 166 && data[165] === 1) {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
    let offset = 166
    while (offset + 4 <= data.length) {
      const type = view.getUint16(offset, true)
      const length = view.getUint16(offset + 2, true)
      if (type === 0 && length === 0) break
      const start = offset + 4
      const end = start + length
      if (end > data.length) break
      const value = data.subarray(start, end)
      if (type === 25 && value.length >= 32) {
        scaledAuthority = bs58.encode(value.subarray(0, 32))
      }
      if (type === 26 && value.length >= 33) paused = value[32] !== 0
      offset = end
    }
  }

  const fingerprint = createHash("sha256")
    .update(
      [
        program,
        String(decimals),
        mintAuthority ?? "-",
        freezeAuthority ?? "-",
        scaledAuthority ?? "-",
      ].join("|")
    )
    .digest("hex")
  return {
    program,
    decimals,
    mintAuthority,
    freezeAuthority,
    scaledAuthority,
    paused,
    fingerprint,
  }
}

async function readMintStates(
  mints: Rows<string>
): Promise<Map<string, MintState>> {
  const endpoint =
    process.env.CHECK_RPC_URL ?? process.env.SOLANA_RPC_URL ?? PUBLIC_RPC
  const connection = new Connection(endpoint, "confirmed")
  const out = new Map<string, MintState>()
  for (let i = 0; i < mints.length; i += 100) {
    const chunk = mints.slice(i, i + 100)
    const keys = chunk.map((mint) => new PublicKey(mint))
    const accounts = await connection.getMultipleAccountsInfo(keys, "confirmed")
    for (let j = 0; j < chunk.length; j++) {
      const account = accounts[j]
      if (!account) continue
      const parsed = parseMint(account.data, account.owner.toBase58())
      if (parsed) out.set(chunk[j], parsed)
    }
  }
  return out
}

function kindOf(assetClass: string | undefined): AssetKind {
  if (assetClass === "etf") return "etf"
  if (assetClass === "commodities") return "commodity"
  if (assetClass === "private") return "private"
  return "stock"
}

function pushReason(reasons: VariantReason[], reason: VariantReason) {
  if (!reasons.includes(reason)) reasons.push(reason)
}

export interface RegistryBuild {
  generatedAt: string
  assets: RealAsset[]
  variants: TokenVariant[]
  warnings: string[]
}

export async function buildRegistry(): Promise<RegistryBuild> {
  const [rwas, stocks, xstocks, ondo, backpack, shift] = await Promise.all([
    fetchRwas(),
    fetchStocks24h(),
    fetchXstocksOfficial(),
    fetchOndoOfficial(),
    fetchBackpackOfficial(),
    fetchShiftOfficial(),
  ])
  const official = new Map<string, Map<string, OfficialEntry>>([
    ["xstocks", xstocks],
    ["ondo", ondo],
    ["backpack", backpack],
    ["shift", shift],
  ])
  const stocksByMint = new Map(stocks.map((row) => [row.id, row]))
  const warnings: string[] = []

  const variants: TokenVariant[] = []
  const assets = new Map<string, RealAsset>()
  const seenMints = new Set<string>()
  const generatedAt = new Date().toISOString()
  const checkedAt = generatedAt.slice(0, 10)

  interface Pending {
    ticker: string
    variant: RwaVariant & { mint: string; issuer: string }
    officialEntry?: OfficialEntry
  }
  const pending: Pending[] = []

  const catalogRows = [...rwas].sort((a, b) => {
    const at = (a.symbol ?? "").toUpperCase()
    const bt = (b.symbol ?? "").toUpperCase()
    if (at !== bt) return at.localeCompare(bt)
    const ai = a.variants?.[0]?.issuer ?? ""
    const bi = b.variants?.[0]?.issuer ?? ""
    if (ai !== bi) return ai.localeCompare(bi)
    return (a.variants?.[0]?.mint ?? "").localeCompare(
      b.variants?.[0]?.mint ?? ""
    )
  })

  for (const row of catalogRows) {
    const ticker = (row.symbol ?? "").trim().toUpperCase()
    if (!ticker || !row.variants?.length) continue
    let asset = assets.get(ticker)
    if (!asset) {
      asset = {
        ticker,
        name: row.name ?? ticker,
        kind: kindOf(row.assetClass),
        isin: null,
        pythFeedId: null,
        logo: row.icon ?? "",
        links: {},
      }
      assets.set(ticker, asset)
    }
    for (const variant of row.variants) {
      if (!variant.mint || !variant.issuer) continue
      if (seenMints.has(variant.mint)) {
        warnings.push(`duplicate catalog mint ${variant.mint} under ${ticker}`)
        continue
      }
      seenMints.add(variant.mint)
      pending.push({
        ticker,
        variant: { ...variant, mint: variant.mint, issuer: variant.issuer },
        officialEntry: official.get(variant.issuer)?.get(variant.mint),
      })
    }
  }

  const mintStates = await readMintStates([...seenMints])
  const lendingByMint = new Map(
    XSTOCKS.map((x) => [x.mint, x.protocols] as const)
  )

  for (const item of pending) {
    const { ticker, variant } = item
    const issuer = variant.issuer as IssuerId
    const stock = stocksByMint.get(variant.mint)
    const mint = mintStates.get(variant.mint)
    const reasons: VariantReason[] = []

    if (!item.officialEntry) pushReason(reasons, "not_on_official_list")
    // stocks/24h is market-data coverage, not the launch catalog: sign-off S4
    // keeps rwas variants that lack a stocks/24h row and falls back to rwas
    // price there. When a row does exist, its verified flag and issuer tag are
    // a cross-check; losing either is drift and makes the variant non-routable.
    if (stock) {
      const tags = stock.tags ?? []
      const issuerTag = tags.includes(issuer) || stock.stockData?.id === issuer
      if (stock.isVerified !== true || !issuerTag) {
        pushReason(reasons, "fingerprint_mismatch")
      }
    }
    if (!mint) pushReason(reasons, "missing_data")
    else {
      if (mint.program !== TOKEN_2022_PROGRAM_ID)
        pushReason(reasons, "missing_data")
      if (
        EXPECTED_DECIMALS[issuer] != null &&
        mint.decimals !== EXPECTED_DECIMALS[issuer]
      ) {
        pushReason(reasons, "fingerprint_mismatch")
      }
      if (!mint.scaledAuthority) pushReason(reasons, "missing_data")
      if (mint.paused) pushReason(reasons, "paused")
    }
    if (variant.tradingStatus && variant.tradingStatus !== "active") {
      pushReason(reasons, "paused")
    }

    const status = reasons.length === 0 ? "verified" : "unverified"
    const decimals = mint?.decimals ?? stock?.decimals ?? 0
    variants.push({
      id: `${issuer}:solana:${variant.mint}`,
      ticker,
      issuer,
      chain: "solana",
      address: variant.mint,
      symbol: stock?.symbol ?? item.officialEntry?.symbol ?? ticker,
      decimals,
      tokenProgram:
        mint?.program === TOKEN_2022_PROGRAM_ID
          ? "token-2022"
          : mint
            ? "token"
            : null,
      status,
      reasons,
      proof: {
        listSource: issuerListSource(issuer),
        listedAt: null,
        checkedAt,
        fingerprint: mint?.fingerprint ?? "",
      },
      lending: lendingByMint.get(variant.mint) ?? [],
      executable: status === "verified",
    })

    const asset = assets.get(ticker)
    if (asset && !asset.isin && item.officialEntry?.isin) {
      asset.isin = item.officialEntry.isin
    }
  }

  variants.sort((a, b) => {
    if (a.ticker !== b.ticker) return a.ticker.localeCompare(b.ticker)
    if (a.issuer !== b.issuer) return a.issuer.localeCompare(b.issuer)
    return a.address.localeCompare(b.address)
  })

  return {
    generatedAt,
    assets: [...assets.values()].sort((a, b) =>
      a.ticker.localeCompare(b.ticker)
    ),
    variants,
    warnings,
  }
}

function render(build: RegistryBuild): string {
  return `// Generated by scripts/stocks-registry-sync.mts on ${build.generatedAt}.
// Do not edit by hand; run \`bun run stocks:sync\`.
import type { RealAsset, TokenVariant } from "@/lib/stocks/types"

export const REGISTRY_GENERATED_AT = ${JSON.stringify(build.generatedAt)}

export const ASSETS_DATA: RealAsset[] = ${JSON.stringify(build.assets, null, 2)}

export const VARIANTS_DATA: TokenVariant[] = ${JSON.stringify(build.variants, null, 2)}
`
}

export async function run(): Promise<number> {
  const build = await buildRegistry()
  for (const warning of build.warnings) console.log(`warning: ${warning}`)
  const verified = build.variants.filter((v) => v.status === "verified").length
  console.log(
    `registry: ${build.assets.length} assets, ${build.variants.length} variants, ${verified} verified`
  )
  const source = render(build)
  if (CHECK_MODE) {
    let current: typeof import("../lib/stocks/registry.data.js")
    try {
      current = await import("../lib/stocks/registry.data.js")
    } catch {
      logError("stocks-registry-check", "registry data file is missing")
      return 1
    }
    // `checkedAt` is the day the live evidence was read, not registry content;
    // ignore it when comparing so the check reports real drift, not midnight.
    const canonical = (rows: TokenVariant[]) =>
      rows.map((row) => ({
        ...row,
        proof: { ...row.proof, checkedAt: "" },
      }))
    if (
      JSON.stringify(current.ASSETS_DATA) !== JSON.stringify(build.assets) ||
      JSON.stringify(canonical(current.VARIANTS_DATA)) !==
        JSON.stringify(canonical(build.variants))
    ) {
      logError(
        "stocks-registry-check",
        "generated output differs from lib/stocks/registry.data.ts"
      )
      return 1
    }
    console.log("registry check passed")
    return 0
  }
  await writeFile(OUT, source)
  console.log("wrote lib/stocks/registry.data.ts")
  return 0
}

if (process.argv[1]?.endsWith("stocks-registry-sync.mts")) {
  try {
    process.exitCode = await run()
  } catch (error) {
    logError("stocks-registry-sync failed", error)
    process.exitCode = 1
  }
}
