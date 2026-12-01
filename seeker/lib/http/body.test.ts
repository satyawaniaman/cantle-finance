import { describe, expect, it } from "bun:test"

import { ApiError } from "@/lib/errors/messages"
import { MAX_BODY_BYTES, readJsonBody } from "@/lib/http/body"

function post(body: string, headers: Record<string, string> = {}): Request {
  return new Request("http://localhost/api/test", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
  })
}

async function failure(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p
  } catch (err) {
    if (err instanceof ApiError) return err
    throw err
  }
  throw new Error("expected an ApiError")
}

describe("readJsonBody", () => {
  it("parses a small JSON body", async () => {
    expect(await readJsonBody(post('{"owner":"abc","n":1}'))).toEqual({
      owner: "abc",
      n: 1,
    })
  })

  it("rejects invalid JSON with 400 invalid_request", async () => {
    const err = await failure(readJsonBody(post("{not json")))
    expect(err.status).toBe(400)
    expect(err.code).toBe("invalid_request")
  })

  it("rejects an empty body with 400", async () => {
    const err = await failure(readJsonBody(post("")))
    expect(err.code).toBe("invalid_request")
  })

  it("rejects a declared content-length over 8 KB with 413", async () => {
    const err = await failure(
      readJsonBody(post("{}", { "content-length": String(MAX_BODY_BYTES + 1) }))
    )
    expect(err.status).toBe(413)
    expect(err.code).toBe("payload_too_large")
  })

  it("rejects an oversized body even when the header is missing", async () => {
    const big = JSON.stringify({ pad: "x".repeat(MAX_BODY_BYTES) })
    const req = post(big)
    req.headers.delete("content-length")
    const err = await failure(readJsonBody(req))
    expect(err.status).toBe(413)
  })

  it("accepts a body exactly at the limit", async () => {
    const body = JSON.stringify({ p: "x".repeat(MAX_BODY_BYTES - 8) })
    expect(body.length).toBe(MAX_BODY_BYTES)
    expect(await readJsonBody(post(body))).toEqual({
      p: "x".repeat(MAX_BODY_BYTES - 8),
    })
  })

  it("turns into a fixed error response", async () => {
    const err = await failure(readJsonBody(post("{")))
    const res = err.toResponse()
    expect(res.status).toBe(400)
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(await res.json()).toEqual({
      error: "invalid_request",
      message: "The request was not valid.",
    })
  })
})
