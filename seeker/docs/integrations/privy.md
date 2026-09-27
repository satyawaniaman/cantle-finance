# Privy integration

## Packages (Pinned_Versions)

| Package                | Version | Notes                                                                                                                                   |
| ---------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `@privy-io/react-auth` | 3.45.0  | Auth, external and embedded Solana wallets. Has an optional peer `@solana/kit >=3.0.3`, satisfied by the app-level `@solana/kit@5.5.1`. |

`PRIVY_APP_SECRET` (server env, optional) is reserved for server-side token verification in the execution spec — unused in this foundation spec.

## Configuration (`lib/privy/provider.tsx`)

Ported from Aeras with these changes (design §5):

```tsx
<PrivyProvider appId={clientEnv.NEXT_PUBLIC_PRIVY_APP_ID} config={{
  loginMethods: ["wallet", "email", "google"],
  appearance: {
    walletChainType: "solana-only",
    walletList: ["detected_solana_wallets", "phantom", "solflare", "backpack", "wallet_connect"],
    landingHeader: "Sign in to Cantle",
  },
  externalWallets: { solana: { connectors: toSolanaWalletConnectors() } },
  embeddedWallets: {
    solana: { createOnLogin: "users-without-wallets" },
    ethereum: { createOnLogin: "off" },
  },
  solana: { rpcs: { "solana:mainnet": { rpc: createSolanaRpc(url), rpcSubscriptions: createSolanaRpcSubscriptions(url.replace(/^http/, "ws")) } } },
}}>
```

Removed from the Aeras version: EVM chains, legal links, the access-token registrar, and `showWalletUIs: false`. Cantle keeps Privy's own confirmation UI for embedded-wallet signing.

⚠ Confirm the `toSolanaWalletConnectors` export exists under this name in `@privy-io/react-auth@3.45.0` at implementation time (task 17.1).

## Wallet resolution: external first, embedded fallback (Req 10.6)

This is a deliberate change from Aeras (which was embedded-only):

- `lib/privy/wallet-pick.ts`: pure resolver, no Privy import, unit-testable —`pickActiveSolanaWallet(wallets, embeddedAddresses)`. Privy lists wallets most-recently-connected first; the resolver prefers the first _external_ wallet, falling back to the embedded one.
- `lib/privy/wallet.ts` (`"use client"`): `useActiveSolanaWallet()` reads embedded addresses from `user.linkedAccounts` (`walletClientType === "privy"`, `chainType === "solana"`), then calls the pure resolver over `useWallets().wallets`.

An external wallet (Phantom, Solflare, Backpack) is the primary signer; the embedded wallet is the fallback for email/social login users who have no external wallet connected.

## Signing_Path (`lib/privy/sign.ts`) — the only code that signs

```ts
export type TxInput = Uint8Array | string
export interface SignableTx {
  transaction: TxInput
  window?: ConfirmWindow
}
export function useSignAndSend(): (
  txs: SignableTx | SignableTx[],
  meta?: SignAndSendMeta
) => Promise<string[]>
```

For each tx, in order: `toTxBytes(input)` → `assertFeePayer(bytes, active.address)` (throws before any wallet prompt if the payer isn't the active wallet) → `useSignTransaction().signTransaction({ transaction: bytes, wallet })` from `@privy-io/react-auth/solana` → `sendAndConfirm(getConnection(), signed, window)`. Emits `tx_sign_requested`, `tx_signed`, `tx_confirmed`, or `tx_failed` along the way.

**Privy's `signAndSendTransaction` is never used.** Broadcasting and confirmation must go through `lib/solana/send-confirm.ts` so they follow the blockhash + `lastValidBlockHeight` confirmation rule and the uncapped-retry rule in `solana-tx-rules.md`. This is why signing (`signTransaction`) and sending are two separate steps.

The Signing_Path accepts wire bytes from either protocol's builder (Kamino or Jupiter) and never branches on which SDK produced them — see `docs/integrations/kamino.md` and `docs/integrations/jupiter-lend.md`.

## Module links

`lib/privy/provider.tsx`, `lib/privy/wallet-pick.ts` (+ `wallet-pick.test.ts`), `lib/privy/wallet.ts`, `lib/privy/sign.ts`. Wired into `app/providers.tsx` (task 17.1).
