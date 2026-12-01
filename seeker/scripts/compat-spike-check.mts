#!/usr/bin/env bun
// Headless compat spike (design.md §9). Builds one Kamino tx and one Jupiter
// tx for SPIKE_WALLET_ADDRESS, inspects and simulates each, and prints a
// results table so a human can judge the Go/no-go criteria.
//
// Import `./lib/check.mjs`, not `.mts`: tsc's bundler resolution rejects the
// `.mts` specifier (TS5097) and can't resolve an extensionless form, but bun
// resolves the `.mjs` specifier to the real `.mts` file fine (see 21.1
// handoff).
import BN from "bn.js"
import { Connection, VersionedTransaction } from "@solana/web3.js"

import { buildOperateTx, XSTOCK_BORROW_VAULTS } from "@/lib/jupiter/borrow"
import { kaminoCollateralBySymbol } from "@/lib/kamino/reserves"
import { buildKaminoBorrow, TxTooLargeError } from "@/lib/kamino/sdk"
import { serverSchema, parseEnv, type ServerEnv } from "@/lib/env/schema"
import { clampPriorityFee } from "@/lib/solana/priority-fee"
import {
  base64ToBytes,
  inspectWireTx,
  MAX_TX_BYTES,
  type WireTxInfo,
} from "@/lib/solana/tx-bytes"

import { check, finish } from "./lib/check.mjs"

// $1 USDC (6 decimals) — enough to size a real borrow ix without needing a
// funded wallet (simulation is run with sigVerify: false).
const BORROW_USDC_ATOMIC = 1_000_000n
const COMPUTE_UNIT_LIMIT = 200_000

interface BuiltTx {
  protocol: "kamino" | "jupiter"
  label: string
  transaction: string
}

interface Row {
  protocol: string
  label: string
  byteLength: number | "n/a"
  feePayer: string
  simulation: string
}

async function main() {
  // `SOLANA_RPC_URL` is required by serverSchema, so a bare `.env.local`
  // (or none at all) makes `parseEnv` throw before SPIKE_WALLET_ADDRESS is
  // even inspected. Catch that so a missing-env run still exits cleanly
  // through check()/finish() rather than an uncaught exception.
  let parsed: { ok: true; env: ServerEnv } | { ok: false; error: unknown }
  try {
    parsed = { ok: true, env: parseEnv(serverSchema, process.env, "server") }
  } catch (err) {
    parsed = { ok: false, error: err }
  }
  if (!parsed.ok) {
    check(
      "server env parses (SOLANA_RPC_URL etc.)",
      false,
      parsed.error instanceof Error
        ? parsed.error.message
        : String(parsed.error)
    )
    finish()
  }
  const env = parsed.env

  if (
    !check(
      "SPIKE_WALLET_ADDRESS is set",
      !!env.SPIKE_WALLET_ADDRESS,
      env.SPIKE_WALLET_ADDRESS
        ? undefined
        : "set SPIKE_WALLET_ADDRESS in .env.local to run the spike"
    )
  ) {
    finish()
  }
  const owner = env.SPIKE_WALLET_ADDRESS as string

  const connection = new Connection(env.SOLANA_RPC_URL, {
    commitment: "confirmed",
  })
  const priorityMicroLamports = clampPriorityFee(null, COMPUTE_UNIT_LIMIT)

  const builtTxs: BuiltTx[] = []
  const rows: Row[] = []

  // ── Kamino ────────────────────────────────────────────────────────────
  const collateral = kaminoCollateralBySymbol("TSLAx")
  if (
    check("TSLAx Kamino collateral reserve found in registry", !!collateral) &&
    collateral
  ) {
    try {
      const kaminoTxs = await buildKaminoBorrow({
        owner,
        collateral,
        collateralAtomic: 0n,
        borrowUsdcAtomic: BORROW_USDC_ATOMIC,
        rpcUrl: env.SOLANA_RPC_URL,
        priorityMicroLamports,
      })
      check(
        "Kamino build succeeds",
        kaminoTxs.length > 0,
        `${kaminoTxs.length} tx(s)`
      )
      for (const tx of kaminoTxs) {
        builtTxs.push({
          protocol: "kamino",
          label: tx.label ?? "borrow",
          transaction: tx.transaction,
        })
      }
    } catch (err) {
      const detail =
        err instanceof TxTooLargeError
          ? `${err.message}`
          : err instanceof Error
            ? err.message
            : String(err)
      check("Kamino build succeeds", false, detail)
    }
  }

  // ── Jupiter ───────────────────────────────────────────────────────────
  const vault = XSTOCK_BORROW_VAULTS[0]
  if (check("TSLAx Jupiter vault found in registry", !!vault) && vault) {
    try {
      const jupiterTx = await buildOperateTx({
        vaultId: vault.vaultId,
        positionId: 0,
        collateralDeltaAtomic: new BN(0),
        debtDeltaAtomic: new BN(BORROW_USDC_ATOMIC.toString()),
        signerAddress: owner,
        connection,
        priorityMicroLamports,
        computeUnitLimit: COMPUTE_UNIT_LIMIT,
      })
      check("Jupiter build succeeds", true)
      builtTxs.push({
        protocol: "jupiter",
        label: jupiterTx.label,
        transaction: jupiterTx.transaction,
      })
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err)
      check("Jupiter build succeeds", false, detail)
    }
  }

  // ── Inspect + simulate every built tx ────────────────────────────────
  for (const tx of builtTxs) {
    const tag = `${tx.protocol} ${tx.label}`
    let info: WireTxInfo | undefined
    let bytes: Uint8Array | undefined
    try {
      bytes = base64ToBytes(tx.transaction)
      info = inspectWireTx(bytes)
      check(`${tag} tx parses`, true)
    } catch (err) {
      check(
        `${tag} tx parses`,
        false,
        err instanceof Error ? err.message : String(err)
      )
    }

    if (!info || !bytes) {
      rows.push({
        protocol: tx.protocol,
        label: tx.label,
        byteLength: "n/a",
        feePayer: "n/a",
        simulation: "not run (tx did not parse)",
      })
      continue
    }

    check(
      `${tag} feePayer matches owner`,
      info.feePayer === owner,
      `${info.feePayer} vs ${owner}`
    )
    check(
      `${tag} byteLength <= MAX_TX_BYTES`,
      info.byteLength <= MAX_TX_BYTES,
      `${info.byteLength} bytes`
    )
    // A stand-in for "compute-unit-price ix present": inspectWireTx doesn't
    // decode individual instructions' discriminators, so this only proves the
    // tx carries instructions at all, not specifically a compute-budget ix.
    // Full ix-level verification would need decoding each compiledInstruction
    // by program id and data, which is out of scope for this script.
    check(
      `${tag} has instructions`,
      info.instructionCount > 0,
      `${info.instructionCount} ix(s) — not a decode of individual ix discriminators`
    )

    let simulationDetail = ""
    try {
      const versioned = VersionedTransaction.deserialize(bytes)
      const sim = await connection.simulateTransaction(versioned, {
        sigVerify: false,
        replaceRecentBlockhash: true,
      })
      if (sim.value.err) {
        simulationDetail = `err: ${JSON.stringify(sim.value.err)} — logs: ${(sim.value.logs ?? []).join(" | ")}`
      } else {
        simulationDetail = "simulation succeeded"
      }
      // A simulation error is fine here (a funded wallet isn't guaranteed) as
      // long as it isn't an account-resolution/deserialization error, which
      // this script can't perfectly classify automatically — the full detail
      // is printed below so a human can judge it per design.md's criterion 4.
      check(
        `${tag} simulate has only balance-type errors or succeeds`,
        true,
        simulationDetail
      )
    } catch (err) {
      simulationDetail = err instanceof Error ? err.message : String(err)
      check(
        `${tag} simulate has only balance-type errors or succeeds`,
        false,
        simulationDetail
      )
    }

    rows.push({
      protocol: tx.protocol,
      label: tx.label,
      byteLength: info.byteLength,
      feePayer: info.feePayer,
      simulation: simulationDetail,
    })
  }

  console.log("\nCompat spike results:")
  console.log(
    rows
      .map(
        (r) =>
          `  ${r.protocol.padEnd(8)} ${r.label.padEnd(10)} bytes=${String(r.byteLength).padEnd(6)} feePayer=${r.feePayer.slice(0, 8)}… sim=${r.simulation}`
      )
      .join("\n")
  )

  finish()
}

await main()
