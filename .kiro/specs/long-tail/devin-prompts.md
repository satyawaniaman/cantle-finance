# Devin session prompts

Start one Devin session per card. Paste the template below and replace `<CARD>`
and `<REPO>`. Launch all cards of a wave at once; start the next wave after
the previous wave's PRs merge (mobile cards can start earlier in fixtures mode).

## Local mode (Devin runs on this Mac)

Each parallel web session gets its own worktree, so sessions never switch
branches under each other:
`git -C ~/Desktop/cantle-finance worktree add ../cantle-finance-<card> -b lt/<card> main`
then symlink `.env` and `.env.local` from the main checkout and `bun install`.
Secrets are already in `~/Desktop/cantle-finance/.env.local`; no Devin secrets
needed. Mobile runs one session at a time in `~/Desktop/cantle-mobile`.
Remove a worktree after its PR merges: `git worktree remove ../cantle-finance-<card>`.

## Template

```
Repo: satyawaniaman/<REPO>. Card: <CARD>.

1. Read AGENTS.md, then .kiro/specs/long-tail/plan.md and tasks.md in
   satyawaniaman/cantle-finance (the mobile repo has a copy at docs/plan.md and
   docs/tasks.md). Implement only card <CARD>. Edit only the files it owns.
2. Install the agent skills for this session (do not commit them in
   cantle-finance): `npx skills add coingecko/skills -y`. In cantle-mobile the
   Solana Mobile skills are already in .agents/skills/; use them.
3. Secrets come from Devin secrets as env vars (COINGECKO_API_KEY etc.). Write
   them only to a gitignored .env.local. Never print, log, or commit them.
   Never put a key in EXPO_PUBLIC_* or NEXT_PUBLIC_*.
4. Never sign or broadcast a real transaction, never run database
   migrations, never send email.
5. Branch lt/<card-id-lowercase> off main. Conventional commits, several small
   commits are fine. Pass the Done_Gate in tasks.md. Open a PR to main with:
   what changed, how to test, screenshots or a recording for UI, and any
   blocker or follow-up. Do not merge it yourself.
6. UI quality is the top judging criterion. Follow the design direction in
   plan.md; every screen needs loading, empty and error states.
```

## Wave order

| Wave | Cards                    | Repo           |
| ---- | ------------------------ | -------------- |
| 1    | W1, W2                   | cantle-finance |
| 1    | M1                       | cantle-mobile  |
| 2    | W3                       | cantle-finance |
| 2    | M2, M3 (after M1 merges) | cantle-mobile  |
| 3    | W4                       | cantle-finance |
| 3    | M4, M5, M6               | cantle-mobile  |
| 4    | D1                       | cantle-finance |
| 4    | U1, then D2              | cantle-mobile  |
| 5    | S1                       | both           |
