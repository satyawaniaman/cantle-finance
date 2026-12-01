// Published buybacks (design §19.1). Each weekly buyback adds its swap,
// burn and reward-funding signatures here in a commit;
// `bun run check:buybacks` verifies every entry on chain. Empty until the
// first buyback after the token launch.

export interface BuybackEntry {
  /** YYYY-MM-DD (UTC) of the Monday the buyback ran. */
  date: string
  /** USDC spent, atomic (6 dp), as a decimal string. */
  usdcSpentAtomic: string
  /** $CANTLE bought, atomic, as a decimal string. */
  cantleBoughtAtomic: string
  /** $CANTLE burned, atomic. */
  cantleBurnedAtomic: string
  /** $CANTLE sent to the staking reward pool, atomic. */
  cantleToStakersAtomic: string
  swapSignature: string
  burnSignature: string
  fundSignature: string
}

export const BUYBACKS: readonly BuybackEntry[] = []
