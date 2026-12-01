import { IconCircleCheck } from "@tabler/icons-react"

// "How Cantle keeps you in control" (design §20.2).
const CONTROLS = [
  [
    "No Cantle contracts",
    "Cantle deploys no smart contracts. Every action runs on Kamino, Jupiter or Streamflow programs.",
  ],
  [
    "Positions stay on the venue",
    "Deposits and loans are native Kamino and Jupiter Lend positions. You can manage them on the venue's own app at any time.",
  ],
  [
    "You sign everything",
    "The server builds unsigned transactions. Your wallet signs; Cantle never holds funds or keys.",
  ],
  [
    "Fee payer check",
    "Before your wallet opens, the app checks the transaction's fee payer is your wallet and refuses anything else.",
  ],
  [
    "Simulated before you sign",
    "Every build is simulated on mainnet first. A failing simulation never reaches your wallet.",
  ],
  [
    "Every fee on its own line",
    "The preview lists the Cantle fee, venue fees and the network fee before you sign.",
  ],
  [
    "Confirmed by block height",
    "Transactions are confirmed against their blockhash and last valid block height, never a bare signature.",
  ],
  [
    "Sanctions screening and region rules",
    "Wallets are screened before any build, and restricted regions are enforced on the server.",
  ],
  [
    "You pick the venue",
    "Cantle never moves or refinances a position between venues on its own.",
  ],
] as const

export function ControlList() {
  return (
    <section
      aria-labelledby="controls-title"
      className="rounded-xl border border-border bg-card p-4"
    >
      <h2 id="controls-title" className="pb-3 font-medium">
        How Cantle keeps you in control
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {CONTROLS.map(([title, body]) => (
          <li key={title} className="flex gap-2">
            <IconCircleCheck
              aria-hidden
              className="mt-0.5 size-4 shrink-0 text-success"
            />
            <span>
              <span className="font-medium">{title}.</span>{" "}
              <span className="text-sm text-muted-foreground">{body}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
