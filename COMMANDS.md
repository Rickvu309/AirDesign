# Commands

When to run each command. Each prints its own usage and says why it stopped. `pnpm rules <word>` prints the rules behind one, each with the `.rule.md` file that has the detail.

- `pnpm gate` is what a push needs. It runs the cheap checks, builds what changed, and runs the tests the change reaches within a 15-second budget. A pass stamps the commit, and `git push` refuses a commit with no stamp. Its last line names what `ci` will also run. Never `--no-verify`.
- `ci` is the judge before the merge. It runs only the parts the PR's diff can affect. `node scripts/change-map.mjs --paths <file>` prints what a path runs. PRs that select over 900 estimated unit test seconds split those files into source shards using `tests/unit-seconds.json`. Smaller selections run in one source job. The merge queue and pushes to `main` select every part, but skip the design scans, and a push to `main` skips journeys.
- `pnpm check` runs every step except the browser tests (used by `ci`). Locally, Vitest refuses full-suite and folder runs and caps workers at 4 (`scripts/local-vitest-guard.rule.md`); set `AIRDESIGN_ALLOW_FULL_UNIT=1` only for an intentional full local `pnpm check` or `pnpm test:unit`, which waits its turn in line. Run a single browser spec with `pnpm test:browser <file>`.
- `pnpm land --title "<title>" --body-file <file>` opens the PR and follows it to merged. Run it in the branch's worktree after the last edit. `--no-follow` opens or updates the PR without merging, `--watch` follows an open PR, `--status` says where it stands, and `--check` stops after the gate's stamp. It merges once the required checks, `ci` and `bar`, pass, and it never reruns `ci`.
- `pnpm pr-body <number> <file>` fixes an open PR's body after the checks `bar` runs on a body. Never `gh pr edit` or `gh api`, which skip them.
- `pnpm check:pdf` exports the sample deck and checks its pages, fonts and text. It needs Poppler.
- `pnpm sweep` lists finished worktrees, branches, old verify evidence and dead Postgres clusters on this machine. A passing gate reminds you to run it. `--apply` removes those candidates and can update the main checkout.
- `pnpm dead-code` lists product code that nothing reaches. `--why=<file>#<name>` prints the chain from a root.
- `pnpm detach <script> [args]` runs a long command in its own session with a log. `pnpm detach --wait` follows it.
- `pnpm new:package <name>` creates a workspace package.
- `pnpm dev` inside `apps/web` or `apps/site` starts that app.
- `pnpm timings` records spec seconds for the browser shards.
- `pnpm aira-eval` runs or scores the [Aira eval](scripts/aira-eval/README.md).

## When a check fails

- A test that fails beside other work and passes alone has found a race. Fix the race, never the test's wait. Tests never retry.
- When named browser, design or journey tests fail and the PR edits none of their files, `pnpm land` takes one fresh run for that head and says so (`scripts/fresh-run.rule.md`). A unit or script test failure stops it.
- Rebase only when GitHub reports a conflict, not because `main` moved.
- `bar` lists what a PR lowers, such as a raised limit or a removed check, and labels it `lowers-the-bar`. That PR needs a countersign from an agent that did not write it: `node scripts/countersign.mjs <pr>` prints what it lowers.
- When `ci` fails on `main`, the red-main bot reverts the commit that made it red, or waits for a second failure, or records a race or an old fault instead (`scripts/red-main-revert.rule.md`).

## Where things are declared

- `scripts/check-steps.mjs` declares each check step once. Set `gate` on a step to run it in the gate.
- `metrics.json` holds each metric's goal or limit. `pnpm check` prints them.
- After `ci` passes on `main`, `.github/workflows/deploy.yml` deploys the web app and the site and moves branch `green`, which Railway deploys the API from. Never delete `green`. `.railway/railway.ts` holds Railway's settings; apply them with `railway config apply`.
