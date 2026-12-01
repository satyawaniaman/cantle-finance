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

## Dashboard configuration

The dashboard is the source of truth, not the code. `provider.tsx`'s
`loginMethods` array **filters** what the dashboard has enabled — passing
`"google"` in code does nothing if Google is off in the dashboard. Privy also
renders the login options in **dashboard order**, not in the order of the code
array, so the on-screen ordering is a dashboard setting.

### Must match the code, or login breaks

| Setting | Value | Why |
|---|---|---|
| Login methods | **Wallet, Email, Google** — wallet first | `loginMethods: ["wallet", "email", "google"]`. Order it wallet-first in the dashboard, since that's the product intent (external wallet is the primary signer). |
| Chains | **Solana enabled** | `walletChainType: "solana-only"` |
| EVM / Ethereum | **off** | `ethereum: { createOnLogin: "off" }`. Cantle is Solana-only; an EVM embedded wallet would be dead weight in the user object. |
| Solana embedded wallets | **enabled**, create for users without wallets | `solana: { createOnLogin: "users-without-wallets" }` |
| WalletConnect | project ID configured | `walletList` includes `wallet_connect`; without the ID that entry silently fails to connect. |
| Allowed domains | `cantlefinance.xyz` (+ localhost on a **separate dev app**). The old `app.` and `waitlist.` hosts redirect to the apex, so they need no entry. | The root layout mounts Privy on every route, so a missing origin breaks init on that host, not just login. |

Privy's checklist says to remove test and development domains from the
production app. The cleaner form of that: run **two Privy apps**, dev and
production, and point `NEXT_PUBLIC_PRIVY_APP_ID` at the right one per
environment. The env var is already per-environment in Vercel, so this costs
nothing.

### Signing: what to enable

Only one capability is actually needed: **transaction signing** for embedded
wallets, which is what `useSignTransaction` calls. The Signing_Path never
calls `useSignMessage`, and message signing is only exercised indirectly by
SIWS during wallet login.

**Keep Privy's confirmation modal on.** `showWalletUIs: false` was
deliberately removed from the ported config — every embedded-wallet signature
should show Privy's own approval UI. Don't disable wallet UIs in the dashboard
or in config.

### Signing: what NOT to enable

Do **not** enable session signers, delegated actions, authorization keys, or
key quorums.

Those features exist so a server can sign on a user's behalf without the user
present. Cantle's architecture is the opposite by design: the user approves
every transaction, and `assertFeePayer` runs before each prompt specifically
so a mismatched builder can never reach the wallet. Enabling delegated
signing would create a path for a server-side key to move a user's collateral
— which contradicts the product rule that every transaction is built for the
protocol the user explicitly picked, and that Cantle never moves a position on
its own.

`PRIVY_APP_SECRET` stays reserved for *verifying* access tokens server-side.
It is not a signing credential and must never become one.

### Security settings that matter more here than in a typical app

Privy's own wording:
[account access is wallet access](https://docs.privy.io/security/implementation-guide/security-checklist),
so a compromised delegated credential directly exposes wallet funds.

That lands harder for Cantle than for most apps. An email or Google user gets
an **embedded wallet**, and that wallet can hold a leveraged borrow position.
A compromised Gmail would therefore mean access to collateral with debt
against it — not just a lost login.

Recommended, roughly in order of value:

1. **MFA (passkey or authenticator app)** for email/OAuth logins. Privy
   recommends requiring it for high-value apps using delegated login. At
   minimum enable it; requiring it is the safer call once real positions exist.
2. **Disable SMS login.** Cantle doesn't use it, but leaving it enabled in the
   dashboard leaves a SIM-swap path reachable. Turn it off.
3. **User-managed recovery** (password, or Google Drive backup) so an embedded
   wallet survives a new device. Google Drive recovery needs Google as a login
   method plus your own OAuth credentials.
4. **Shorten the session.** The default is 30 days, which is long for an app
   that can open debt positions.
5. **HttpOnly cookies**, available after verifying domain ownership in the
   dashboard.
6. **OAuth hygiene**: set the allowed redirect URLs, keep Google as the only
   provider, and review the scopes.

### An open product question this surfaces

Email and Google login give a user a fresh embedded wallet — which holds no
xStocks. For the borrow flow at launch, that user can't actually do anything:
the product borrows against collateral they already hold.

Two coherent positions:

- **Wallet-only at launch.** Smallest surface, no MFA/recovery burden, and it
  matches who the product is for — xStock holders already have a wallet. Email
  and Google come back when Buy/Swap ships and an embedded wallet has a
  purpose.
- **Keep email and Google now**, accepting the MFA and recovery work, because
  Buy/Swap is on the roadmap and a funded embedded wallet is exactly how a
  non-crypto user would arrive.

This is a product call, not a technical one. The code supports both — dropping
them is removing two strings from `loginMethods` and disabling them in the
dashboard.

## Module links

`lib/privy/provider.tsx`, `lib/privy/wallet-pick.ts` (+ `wallet-pick.test.ts`), `lib/privy/wallet.ts`, `lib/privy/sign.ts`. Wired into `app/providers.tsx` (task 17.1).
