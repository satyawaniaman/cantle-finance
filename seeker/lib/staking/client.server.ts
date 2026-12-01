import "server-only"

// One Streamflow staking client per instance (design §18), on the server
// Helius URL, mainnet program ids.
import { ICluster } from "@streamflow/common"
import { SolanaStakingClient } from "@streamflow/staking"

import { serverEnv } from "@/lib/env/server"

let client: SolanaStakingClient | null = null

export function getStakingClient(): SolanaStakingClient {
  client ??= new SolanaStakingClient({
    clusterUrl: serverEnv.SOLANA_RPC_URL,
    cluster: ICluster.Mainnet,
    commitment: "confirmed",
  })
  return client
}
