# Commands

Each command prints its usage and says why it stopped. `pnpm rules <word>` prints the rules behind one, each with the `.rule.md` that has the detail.

- `pnpm gate` stamps a commit; `git push` refuses one without a stamp. `ci` is the judge before the merge. `pnpm land` opens the PR and follows it to merged.
- A test that fails beside other work and passes alone has found a race. Fix the race, never the test's wait.
- Rebase only when GitHub reports a conflict, not because `main` moved.
- `tooling/check/check-steps.mjs` declares each check step, and `metrics.json` each metric's limit.
