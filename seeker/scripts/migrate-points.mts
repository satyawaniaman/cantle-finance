// Points schema (design §15.1).
//
// ⚠ SAFETY: this writes to whatever database DATABASE_URL points at, which
// may be PRODUCTION. Agents never run it; the user does, once, by hand:
//
//   bun run migrate:points
//
// Every statement is `create … if not exists`; nothing is dropped or
// altered, so running it twice is a no-op. No email or other personal
// field exists in these tables.
import { neon } from "@neondatabase/serverless"
import { z } from "zod"

const env = z
  .object({ DATABASE_URL: z.string().url() })
  .safeParse({ DATABASE_URL: process.env.DATABASE_URL })
if (!env.success) {
  process.stderr.write("DATABASE_URL is not set or is not a URL.\n")
  process.exit(1)
}

const sql = neon(env.data.DATABASE_URL)

const STATEMENTS: string[] = [
  `create table if not exists points_wallets (
    wallet          text primary key check (wallet ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
    referral_code   text not null unique check (referral_code ~ '^[A-HJ-NP-Z2-9]{8}$'),
    referred_by     text references points_wallets (wallet),
    referred_at     timestamptz,
    created_at      timestamptz not null default now(),
    check (referred_by is null or referred_by <> wallet)
  )`,
  `create table if not exists points_txs (
    signature   text primary key check (signature ~ '^[1-9A-HJ-NP-Za-km-z]{86,88}$'),
    wallet      text not null references points_wallets (wallet),
    family      text not null check (family in ('kamino', 'jupiter-vault', 'jupiter-earn', 'swap', 'staking')),
    legs        jsonb not null,
    slot        bigint not null,
    block_time  timestamptz not null,
    verified_at timestamptz not null default now()
  )`,
  `create index if not exists points_txs_wallet_time_idx on points_txs (wallet, block_time desc)`,
  `create table if not exists points_positions (
    position_key     text primary key,
    wallet           text not null references points_wallets (wallet),
    side             text not null check (side in ('supply', 'debt', 'stake')),
    mint             text not null,
    credited_atomic  numeric(39, 0) not null default 0 check (credited_atomic >= 0),
    credited_points  bigint not null default 0 check (credited_points >= 0),
    version          bigint not null default 0,
    validated_at     timestamptz,
    created_at       timestamptz not null default now()
  )`,
  `create index if not exists points_positions_wallet_idx on points_positions (wallet)`,
  `create index if not exists points_positions_validated_idx on points_positions (validated_at nulls first) where credited_atomic > 0`,
  `create table if not exists points_position_nfts (
    position_key   text not null references points_positions (position_key),
    nft_id         integer not null check (nft_id > 0),
    position_mint  text not null,
    primary key (position_key, nft_id)
  )`,
  `create table if not exists points_events (
    id              bigint generated always as identity primary key,
    wallet          text not null references points_wallets (wallet),
    signature       text references points_txs (signature),
    position_key    text references points_positions (position_key),
    parent_id       bigint references points_events (id),
    source          text not null check (source in ('activity', 'referral')),
    kind            text not null check (kind in ('swap', 'deposit', 'borrow', 'stake',
                      'withdraw', 'repay', 'unstake', 'reconcile')),
    status          text not null check (status in ('pending', 'settled', 'void')),
    amount_atomic   numeric(39, 0),
    settled_atomic  numeric(39, 0),
    points          bigint not null,
    unlock_at       timestamptz,
    created_at      timestamptz not null default now(),
    settled_at      timestamptz,
    check (status <> 'pending' or (unlock_at is not null and settled_at is null)),
    check (status <> 'settled' or settled_at is not null)
  )`,
  `create unique index if not exists points_events_tx_key
    on points_events (signature, wallet, source, coalesce(position_key, ''))
    where signature is not null`,
  `create index if not exists points_events_wallet_status_idx on points_events (wallet, status, settled_at desc)`,
  `create index if not exists points_events_key_pending_idx on points_events (position_key, unlock_at) where status = 'pending'`,
]

for (const statement of STATEMENTS) {
  await sql.query(statement)
}
process.stdout.write(`points schema: ${STATEMENTS.length} statements applied\n`)
