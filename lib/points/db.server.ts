import "server-only"

// Points database access (design §15.2, §15.3). Every value is a bound
// parameter through Neon's tagged template; every write is one statement
// built from CTEs. With DATABASE_URL unset, `requireDb()` throws 503
// `rewards_unavailable` before any query, so the routes make no DB call.
import { neon, type NeonQueryFunction } from "@neondatabase/serverless"

import { serverEnv } from "@/lib/env/server"
import { ApiError } from "@/lib/errors/messages"
import { newReferralCode } from "@/lib/points/referral"

export type Sql = NeonQueryFunction<false, false>

let client: Sql | null = null

/** The Neon client, or null when DATABASE_URL is unset or empty. */
export function pointsDb(): Sql | null {
  const url = serverEnv.DATABASE_URL
  if (!url) return null
  client ??= neon(url)
  return client
}

export function requireDb(): Sql {
  const sql = pointsDb()
  if (!sql) throw new ApiError("rewards_unavailable", 503)
  return sql
}

type Row = Record<string, unknown>

const big = (v: unknown): bigint =>
  v === null || v === undefined ? 0n : BigInt(String(v).split(".")[0])
const iso = (v: unknown): string | null =>
  v === null || v === undefined ? null : new Date(String(v)).toISOString()

// ---------------------------------------------------------------------------
// Reads

export interface Summary {
  total: bigint
  pending: bigint
  nextUnlockAt: string | null
  perDay: bigint
  referral: bigint
}

export async function summary(sql: Sql, wallet: string): Promise<Summary> {
  const [r] = (await sql`
    select
      coalesce(sum(points) filter (where status = 'settled'), 0) as total,
      coalesce(sum(points) filter (where status = 'pending'), 0) as pending,
      min(unlock_at) filter (where status = 'pending') as next_unlock_at,
      coalesce(sum(points) filter (where status = 'settled'
               and settled_at > now() - interval '7 days'), 0) / 7 as per_day,
      coalesce(sum(points) filter (where status = 'settled' and source = 'referral'), 0) as referral_points
    from points_events where wallet = ${wallet}`) as Row[]
  const total = big(r?.total)
  return {
    total: total < 0n ? 0n : total,
    pending: big(r?.pending),
    nextUnlockAt: iso(r?.next_unlock_at),
    perDay: big(r?.per_day),
    referral: big(r?.referral_points),
  }
}

export async function rankOf(sql: Sql, wallet: string): Promise<number | null> {
  const rows = (await sql`
    with totals as (
      select wallet, greatest(sum(points), 0) as total,
             min(settled_at) filter (where points > 0) as first_points_at
        from points_events where status = 'settled' group by wallet
    ), ranked as (
      select wallet, rank() over (order by total desc, first_points_at asc nulls last) as rank
        from totals where total > 0
    )
    select rank from ranked where wallet = ${wallet}`) as Row[]
  return rows[0] ? Number(rows[0].rank) : null
}

export async function leaderboard(
  sql: Sql,
  limit: number
): Promise<{ rank: number; wallet: string; points: bigint }[]> {
  const rows = (await sql`
    with totals as (
      select wallet, greatest(sum(points), 0) as total,
             min(settled_at) filter (where points > 0) as first_points_at
        from points_events where status = 'settled' group by wallet
    ), ranked as (
      select wallet, total, rank() over (order by total desc, first_points_at asc nulls last) as rank
        from totals where total > 0
    )
    select rank, wallet, total from ranked order by rank limit ${limit}`) as Row[]
  return rows.map((r) => ({
    rank: Number(r.rank),
    wallet: String(r.wallet),
    points: big(r.total),
  }))
}

export async function walletRow(
  sql: Sql,
  wallet: string
): Promise<{ referralCode: string; referredBy: string | null } | null> {
  const rows = (await sql`
    select referral_code, referred_by from points_wallets where wallet = ${wallet}`) as Row[]
  if (!rows[0]) return null
  return {
    referralCode: String(rows[0].referral_code),
    referredBy: rows[0].referred_by ? String(rows[0].referred_by) : null,
  }
}

export async function refereeCount(sql: Sql, wallet: string): Promise<number> {
  const [r] = (await sql`
    select count(*) as n from points_wallets where referred_by = ${wallet}`) as Row[]
  return Number(r?.n ?? 0)
}

export async function walletByCode(
  sql: Sql,
  code: string
): Promise<string | null> {
  const rows = (await sql`
    select wallet from points_wallets where referral_code = ${code}`) as Row[]
  return rows[0] ? String(rows[0].wallet) : null
}

export async function hasActivity(sql: Sql, wallet: string): Promise<boolean> {
  const rows = (await sql`
    select 1 from points_events where wallet = ${wallet} and source = 'activity' limit 1`) as Row[]
  return rows.length > 0
}

export async function txKnown(sql: Sql, signature: string): Promise<boolean> {
  const rows = (await sql`
    select 1 from points_txs where signature = ${signature}`) as Row[]
  return rows.length > 0
}

export async function swapPointsLast24h(
  sql: Sql,
  wallet: string
): Promise<bigint> {
  const [r] = (await sql`
    select coalesce(sum(points), 0) as p from points_events
     where wallet = ${wallet} and source = 'activity' and kind = 'swap'
       and status = 'settled' and settled_at > now() - interval '24 hours'`) as Row[]
  return big(r?.p)
}

export interface KeyRow {
  positionKey: string
  side: "supply" | "debt" | "stake"
  mint: string
  creditedAtomic: bigint
  creditedPoints: bigint
  version: bigint
}

export async function keyRows(sql: Sql, wallet: string): Promise<KeyRow[]> {
  const rows = (await sql`
    select position_key, side, mint, credited_atomic, credited_points, version
      from points_positions where wallet = ${wallet}`) as Row[]
  return rows.map((r) => ({
    positionKey: String(r.position_key),
    side: r.side as KeyRow["side"],
    mint: String(r.mint),
    creditedAtomic: big(r.credited_atomic),
    creditedPoints: big(r.credited_points),
    version: big(r.version),
  }))
}

export interface PendingDbRow {
  id: bigint
  positionKey: string
  amountAtomic: bigint
  points: bigint
  /** Unix seconds. */
  unlockAt: number
}

export async function pendingRows(
  sql: Sql,
  wallet: string
): Promise<PendingDbRow[]> {
  const rows = (await sql`
    select id, position_key, amount_atomic, points, unlock_at from points_events
     where wallet = ${wallet} and source = 'activity' and status = 'pending'`) as Row[]
  return rows.map((r) => ({
    id: big(r.id),
    positionKey: String(r.position_key),
    amountAtomic: big(r.amount_atomic),
    points: big(r.points),
    unlockAt: Math.floor(new Date(String(r.unlock_at)).getTime() / 1000),
  }))
}

export async function nftRows(
  sql: Sql,
  wallet: string
): Promise<{ positionKey: string; nftId: number; positionMint: string }[]> {
  const rows = (await sql`
    select n.position_key, n.nft_id, n.position_mint from points_position_nfts n
      join points_positions p on p.position_key = n.position_key
     where p.wallet = ${wallet}`) as Row[]
  return rows.map((r) => ({
    positionKey: String(r.position_key),
    nftId: Number(r.nft_id),
    positionMint: String(r.position_mint),
  }))
}

export async function topWallets(sql: Sql, limit: number): Promise<string[]> {
  return (await leaderboard(sql, limit)).map((r) => r.wallet)
}

export async function oldestWallets(
  sql: Sql
): Promise<{ wallet: string; creditedKeys: number }[]> {
  const rows = (await sql`
    select wallet, count(*) as credited_keys, min(validated_at) as oldest
      from points_positions where credited_atomic > 0
     group by wallet order by oldest asc nulls first limit 5000`) as Row[]
  return rows.map((r) => ({
    wallet: String(r.wallet),
    creditedKeys: Number(r.credited_keys),
  }))
}

export async function oldestValidatedAgeHours(
  sql: Sql
): Promise<number | null> {
  const [r] = (await sql`
    select extract(epoch from now() - min(validated_at)) / 3600 as h
      from points_positions where credited_atomic > 0`) as Row[]
  return r?.h === null || r?.h === undefined ? null : Number(r.h)
}

// ---------------------------------------------------------------------------
// Writes

/** Creates the wallet row with a fresh referral code (retries a code clash). */
export async function ensureWallet(
  sql: Sql,
  wallet: string,
  referredBy: string | null = null
): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = newReferralCode()
    try {
      await sql`
        insert into points_wallets (wallet, referral_code, referred_by, referred_at)
        values (${wallet}, ${code}, ${referredBy}, ${referredBy ? new Date().toISOString() : null})
        on conflict (wallet) do nothing`
      return
    } catch (err) {
      if (!/referral_code/.test(String(err))) throw err
    }
  }
  throw new Error("could not allocate a referral code")
}

export async function ensurePositions(
  sql: Sql,
  wallet: string,
  keys: readonly { positionKey: string; side: string; mint: string }[]
): Promise<void> {
  if (keys.length === 0) return
  await sql`
    insert into points_positions (position_key, wallet, side, mint)
    select k.position_key, ${wallet}, k.side, k.mint
      from jsonb_to_recordset(${JSON.stringify(
        keys.map((k) => ({
          position_key: k.positionKey,
          side: k.side,
          mint: k.mint,
        }))
      )}::jsonb) as k(position_key text, side text, mint text)
    on conflict (position_key) do nothing`
}

export async function insertNfts(
  sql: Sql,
  nfts: readonly { positionKey: string; nftId: number; positionMint: string }[]
): Promise<void> {
  if (nfts.length === 0) return
  await sql`
    insert into points_position_nfts (position_key, nft_id, position_mint)
    select n.position_key, n.nft_id, n.position_mint
      from jsonb_to_recordset(${JSON.stringify(
        nfts.map((n) => ({
          position_key: n.positionKey,
          nft_id: n.nftId,
          position_mint: n.positionMint,
        }))
      )}::jsonb) as n(position_key text, nft_id integer, position_mint text)
    on conflict do nothing`
}

export interface EntryLeg {
  positionKey: string | null
  kind: string
  status: "pending" | "settled"
  amountAtomic: bigint | null
  points: bigint
  unlockAt: string | null
  settledAt: string | null
  settledAtomic: bigint | null
}

/**
 * The claim insert (§15.2): the tx row, the activity rows and the
 * referrer's mirrored rows in one statement. False when another request
 * credited the signature first.
 */
export async function insertClaim(
  sql: Sql,
  args: {
    signature: string
    wallet: string
    family: string
    legsJson: string
    slot: number
    blockTime: string
    entries: readonly EntryLeg[]
  }
): Promise<boolean> {
  const entries = JSON.stringify(
    args.entries.map((e) => ({
      position_key: e.positionKey,
      kind: e.kind,
      status: e.status,
      amount_atomic: e.amountAtomic?.toString() ?? null,
      points: e.points.toString(),
      unlock_at: e.unlockAt,
      settled_at: e.settledAt,
      settled_atomic: e.settledAtomic?.toString() ?? null,
    }))
  )
  const rows = (await sql`
    with t as (
      insert into points_txs (signature, wallet, family, legs, slot, block_time)
      values (${args.signature}, ${args.wallet}, ${args.family}, ${args.legsJson}::jsonb,
              ${args.slot}, ${args.blockTime})
      on conflict (signature) do nothing
      returning signature
    ), a as (
      insert into points_events (wallet, signature, position_key, source, kind, status,
                                 amount_atomic, points, unlock_at, settled_at, settled_atomic)
      select ${args.wallet}, t.signature, l.position_key, 'activity', l.kind, l.status,
             l.amount_atomic, l.points, l.unlock_at, l.settled_at, l.settled_atomic
        from t, jsonb_to_recordset(${entries}::jsonb) as l(position_key text, kind text,
             status text, amount_atomic numeric, points bigint, unlock_at timestamptz,
             settled_at timestamptz, settled_atomic numeric)
      returning id, points, status, kind, position_key, unlock_at, settled_at
    ), r as (
      insert into points_events (wallet, signature, position_key, parent_id, source, kind,
                                 status, points, unlock_at, settled_at)
      select pw.referred_by, ${args.signature}, a.position_key, a.id, 'referral', a.kind,
             a.status, trunc(a.points * 1000 / 10000)::bigint, a.unlock_at, a.settled_at
        from a join points_wallets pw on pw.wallet = ${args.wallet}
       where pw.referred_by is not null
      returning id
    )
    select (select count(*) from t) as credited`) as Row[]
  return Number(rows[0]?.credited ?? 0) > 0
}

export interface KeyUpdate {
  id: bigint
  status: "pending" | "settled" | "void"
  points: bigint
  amountAtomic: bigint | null
  settledAtomic: bigint | null
}

/**
 * The version-guarded key statement (§15.2): the key's new credited state,
 * its pending-row updates (mirrored to referral rows) and an optional debit
 * event. False when the version moved (nothing was written).
 */
export async function keyStatement(
  sql: Sql,
  args: {
    wallet: string
    positionKey: string
    version: bigint
    nextAtomic: bigint
    nextPoints: bigint
    validated: boolean
    updates: readonly KeyUpdate[]
    debit: { kind: string; atomic: bigint; points: bigint } | null
    signature: string | null
  }
): Promise<boolean> {
  const updates = JSON.stringify(
    args.updates.map((u) => ({
      id: u.id.toString(),
      status: u.status,
      points: u.points.toString(),
      amount_atomic: u.amountAtomic?.toString() ?? null,
      settled_atomic: u.settledAtomic?.toString() ?? null,
    }))
  )
  const debitKind = args.debit?.kind ?? "reconcile"
  const debitAtomic = (args.debit?.atomic ?? 0n).toString()
  const debitPoints = (args.debit?.points ?? 0n).toString()
  const rows = (await sql`
    with k as (
      update points_positions
         set credited_atomic = ${args.nextAtomic.toString()}::numeric,
             credited_points = ${args.nextPoints.toString()}::bigint,
             version = version + 1,
             validated_at = case when ${args.validated} then now() else validated_at end
       where position_key = ${args.positionKey} and version = ${args.version.toString()}::bigint
      returning position_key
    ), e as (
      update points_events pe
         set status = u.status, points = u.points,
             amount_atomic = coalesce(u.amount_atomic, pe.amount_atomic),
             settled_atomic = u.settled_atomic,
             settled_at = case when u.status = 'settled' then now() else pe.settled_at end
        from k, jsonb_to_recordset(${updates}::jsonb) as u(id bigint, status text,
             points bigint, amount_atomic numeric, settled_atomic numeric)
       where pe.id = u.id and pe.status = 'pending'
      returning pe.id, pe.points, pe.status
    ), r as (
      update points_events re
         set points = trunc(e.points * 1000 / 10000)::bigint, status = e.status,
             settled_at = case when e.status = 'settled' then now() else re.settled_at end
        from e
       where re.parent_id = e.id and re.source = 'referral'
      returning re.id
    ), d as (
      insert into points_events (wallet, signature, position_key, source, kind, status,
                                 amount_atomic, settled_atomic, points, settled_at)
      select ${args.wallet}, ${args.signature}, k.position_key, 'activity', ${debitKind},
             'settled', ${debitAtomic}::numeric, ${debitAtomic}::numeric,
             -${debitPoints}::bigint, now()
        from k where ${debitPoints}::bigint > 0
      returning id, points
    ), dr as (
      insert into points_events (wallet, position_key, parent_id, source, kind, status,
                                 points, settled_at)
      select pw.referred_by, ${args.positionKey}, d.id, 'referral', ${debitKind}, 'settled',
             trunc(d.points * 1000 / 10000)::bigint, now()
        from d join points_wallets pw on pw.wallet = ${args.wallet}
       where pw.referred_by is not null
      returning id
    )
    select (select count(*) from k) as updated`) as Row[]
  return Number(rows[0]?.updated ?? 0) > 0
}

export async function touchValidated(
  sql: Sql,
  keys: readonly string[]
): Promise<void> {
  if (keys.length === 0) return
  await sql`
    update points_positions set validated_at = now()
     where position_key = any(${keys as string[]})`
}

/** Binds `wallet` to `referrer`; false when it already has a referrer. */
export async function bindReferrer(
  sql: Sql,
  wallet: string,
  referrer: string
): Promise<boolean> {
  await ensureWallet(sql, wallet)
  const rows = (await sql`
    update points_wallets set referred_by = ${referrer}, referred_at = now()
     where wallet = ${wallet} and referred_by is null
    returning wallet`) as Row[]
  return rows.length > 0
}
