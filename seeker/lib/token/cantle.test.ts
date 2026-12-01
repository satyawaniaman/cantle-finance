import { join } from "node:path"

import { describe, expect, test } from "bun:test"

import { CANTLE_LAUNCH, CANTLE_LAUNCH_COPY } from "@/lib/token/cantle"

const POST = join(
  import.meta.dir,
  "..",
  "..",
  "content",
  "blog",
  "cantle-token-launch.tsx"
)

const STRINGS: string[] = [
  "22 December 2026",
  "Meteora DAMM v2",
  "1,000,000,000",
  "2%",
  "5%",
  "six months",
  "no cliff",
  "no presale",
]

describe("CANTLE_LAUNCH", () => {
  test("the copy holds exactly the eight launch strings", () => {
    expect(Object.values(CANTLE_LAUNCH_COPY) as string[]).toEqual(STRINGS)
  })

  test("every launch string appears in the launch post", async () => {
    const text = await Bun.file(POST).text()
    for (const s of STRINGS) expect(text).toContain(s)
  })

  test("the numbers agree with the copy", () => {
    expect(CANTLE_LAUNCH.totalSupply.toLocaleString("en-US")).toBe(
      CANTLE_LAUNCH_COPY.supply
    )
    expect(`${CANTLE_LAUNCH.poolFeePct}%`).toBe(CANTLE_LAUNCH_COPY.poolFee)
    expect(`${CANTLE_LAUNCH.teamPct}%`).toBe(CANTLE_LAUNCH_COPY.team)
    expect(CANTLE_LAUNCH.venue).toBe(CANTLE_LAUNCH_COPY.venue)
    expect(CANTLE_LAUNCH.presale).toBe(false)
  })
})
