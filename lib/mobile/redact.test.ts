import { describe, expect, it } from "bun:test"

import { rpcUrlSecretCandidates } from "@/lib/mobile/redact"

const queryCredential = "query-credential-123"
const pathCredential = "path-credential-123"

describe("rpcUrlSecretCandidates", () => {
  it("extracts query values and long path segments without returning the URL", () => {
    expect(
      rpcUrlSecretCandidates(
        `https://rpc.example.test/v2/${pathCredential}?api-key=${queryCredential}`
      )
    ).toEqual([queryCredential, pathCredential])
    expect(rpcUrlSecretCandidates("not a url")).toEqual([])
  })
})
