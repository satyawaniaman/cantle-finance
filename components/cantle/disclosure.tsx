// The disclosure every token, staking and buyback surface carries
// (single-app.md "Disclosures").
export function Disclosure() {
  return (
    <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
      <span className="font-medium text-foreground">
        Not investment advice. No promise of returns.
      </span>{" "}
      $CANTLE is a token with no claim on Cantle&apos;s revenue or assets.
      Buybacks and staker rewards are discretionary, can change with one
      week&apos;s notice, and may pause. Token prices can go to zero.
    </p>
  )
}
