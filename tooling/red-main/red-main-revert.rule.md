# A red main is reverted by a machine, never for a race, an old fault or an old style: a certain red reverts the first red commit at once, a suspect red waits for a second red on the same test, a test that also fails at the last green commit is recorded instead, and a style-matrix test that fails only in a style a pull request does not sweep is fixed forward

`tooling/red-main/red-main-revert.mjs` with its verdict in `tooling/red-main/red-main-verdict.mjs`, run by `.github/workflows/red-main-revert.yml`, tested in `tooling/red-main/red-main-revert.test.mjs`, `tooling/red-main/red-main-old-styles.test.mjs`, `tooling/red-main/red-main-verdict.test.mjs`, `tooling/red-main/red-main-green-rerun.test.mjs` and `tooling/red-main/red-main-race.test.mjs`.

An old-style red reverts nothing: its pull request passed on House and Midnight, so the bot names the first red commit, its pull request and the line that reruns the first failure on the "main is red" issue, and `deploy`, which waits for a green push `ci`, keeps the last green commit until main is green.

Drill the live revert path with `gh workflow run red-main-revert.yml -f drill_sha=<full-sha>`. Pick a small docs-only commit from recent first-parent `main` whose changes still apply in reverse. Verify the PR author, the two workflow links, the closed PR and the deleted branch.

Drill the green rerun with `gh workflow run red-main-revert.yml --ref <branch> -f rerun_run=<red run id>`. It reverts, records and comments nothing.

A fast-check failure prints its seed and path; `AIRDESIGN_PROPERTY_REPLAY='{"seed":<seed>,"path":"<path>"}'` replays them (`tooling/shared/property-seed.mjs`).
