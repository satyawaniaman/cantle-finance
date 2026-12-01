import { describe, expect, it } from "bun:test"

import { ComplianceError } from "@/lib/compliance/pipeline"
import { ApiError, ERROR_MESSAGES } from "@/lib/errors/messages"
import { PriceUnavailableError } from "@/lib/kamino/errors"
import { buildErrorResponse, mapBuildError } from "@/lib/markets/build-errors"
import { TxTooLargeError } from "@/lib/solana/tx-too-large"

describe("mapBuildError", () => {
  it("maps a pair whose legs fit alone to tx_too_large with stepMode true", () => {
    const m = mapBuildError(
      new TxTooLargeError({
        stepMode: true,
        bytes: 1400,
        builder: "kamino:deposit+borrow",
      })
    )
    expect(m.status).toBe(422)
    expect(m.code).toBe("tx_too_large")
    expect(m.body).toEqual({
      error: "tx_too_large",
      message: ERROR_MESSAGES.tx_too_large,
      stepMode: true,
    })
    expect(m.log).toBe("warn")
  })

  it("maps anything else too large to stepMode false with the venue link", () => {
    const kamino = mapBuildError(
      new TxTooLargeError({
        stepMode: false,
        venueUrl: "https://app.kamino.finance/",
        bytes: 1300,
        builder: "kamino:repay",
      })
    )
    expect(kamino.status).toBe(422)
    expect(kamino.body.stepMode).toBe(false)
    expect(kamino.body.venueUrl).toBe("https://app.kamino.finance/")

    const jupiter = mapBuildError(
      new TxTooLargeError({
        stepMode: false,
        venueUrl: "https://jup.ag/lend",
        bytes: 1300,
        builder: "jupiter:operate",
      })
    )
    expect(jupiter.body.venueUrl).toBe("https://jup.ag/lend")
  })

  it("never puts the builder or byte count in the body", () => {
    const m = mapBuildError(
      new TxTooLargeError({ stepMode: false, bytes: 1300, builder: "x" })
    )
    expect(JSON.stringify(m.body)).not.toContain("1300")
    expect(m.body.venueUrl).toBeNull()
  })

  it("maps a missing Kamino price to 503 price_unavailable", () => {
    const m = mapBuildError(new PriceUnavailableError(["ReserveA"]))
    expect(m.status).toBe(503)
    expect(m.body).toEqual({
      error: "price_unavailable",
      message: "Kamino prices are updating; try again shortly.",
    })
    expect(JSON.stringify(m.body)).not.toContain("ReserveA")
  })

  it("keeps ApiError and ComplianceError codes, statuses and headers", () => {
    const terms = mapBuildError(new ComplianceError("terms_required", 428))
    expect(terms.status).toBe(428)
    expect(terms.code).toBe("terms_required")
    expect(terms.log).toBe("none")

    const limited = mapBuildError(
      new ComplianceError("rate_limited", 429, undefined, {
        "retry-after": "12",
      })
    )
    expect(limited.headers).toEqual({ "retry-after": "12" })

    const sim = mapBuildError(
      new ApiError("simulation_failed", 422, {
        detail: "Program log: Error: insufficient funds",
      })
    )
    expect(sim.body.message).toBe("Program log: Error: insufficient funds")
    expect(sim.log).toBe("warn")
  })

  it("maps an unknown error to venue_error without its message", () => {
    const m = mapBuildError(new Error("https://rpc.example/?api-key=secret"))
    expect(m.status).toBe(502)
    expect(m.code).toBe("venue_error")
    expect(JSON.stringify(m.body)).not.toContain("secret")
    expect(m.log).toBe("error")
  })

  it("builds a no-store JSON response", async () => {
    const res = buildErrorResponse(
      mapBuildError(new PriceUnavailableError(["r"]))
    )
    expect(res.status).toBe(503)
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(((await res.json()) as { error: string }).error).toBe(
      "price_unavailable"
    )
  })
})
