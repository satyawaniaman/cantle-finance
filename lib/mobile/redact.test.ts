import { describe, expect, it } from "bun:test"

import { rpcUrlSecretCandidates } from "@/lib/mobile/redact"

describe("rpcUrlSecretCandidates", () => {
  it("extracts query values and long path segments without returning the URL", () => {
    expect(
      rpcUrlSecretCandidates(
        "https://rpc.example.test/v2/pathsecretkey123?api-key=querysecretkey123"
      )
    ).toEqual(["querysecretkey123", "pathsecretkey123"])
    expect(rpcUrlSecretCandidates("not a url")).toEqual([])
  })
})
