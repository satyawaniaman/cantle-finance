import { describe, expect, test } from "bun:test"

import { PHASE2_KEY_BUDGET, planReconcileRun } from "@/lib/points/plan"

const w = (i: number) => `wallet${i}`

describe("planReconcileRun", () => {
  test("phase 1 takes the top 100; phase 2 still runs outside them", () => {
    const top = Array.from({ length: 250 }, (_, i) => w(i))
    const oldest = Array.from({ length: 300 }, (_, i) => ({
      wallet: w(i),
      creditedKeys: 1,
    }))
    const { phase1, phase2 } = planReconcileRun({ top, oldest })
    expect(phase1).toHaveLength(100)
    expect(phase2[0]).toBe(w(100))
    expect(phase2.some((x) => phase1.includes(x))).toBe(false)
  })
  test("phase 2 stops at the key budget, counting credited keys", () => {
    const oldest = Array.from({ length: 50 }, (_, i) => ({
      wallet: w(i),
      creditedKeys: 50,
    }))
    const { phase2 } = planReconcileRun({ top: [], oldest })
    expect(phase2).toHaveLength(PHASE2_KEY_BUDGET / 50)
  })
  test("keeps the input order (null validated_at sorts first in SQL)", () => {
    const oldest = [
      { wallet: "never-validated", creditedKeys: 1 },
      { wallet: "older", creditedKeys: 1 },
    ]
    expect(planReconcileRun({ top: [], oldest }).phase2).toEqual([
      "never-validated",
      "older",
    ])
  })
})
