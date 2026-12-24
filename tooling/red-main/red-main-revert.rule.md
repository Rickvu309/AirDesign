# A red main is reverted by a machine, never for a race, a flake or an old fault: a certain red reverts the first red commit at once, a suspect red waits for a second red on the same test, a test that also fails at the last green commit is recorded instead, and a unit or script test that passes three times in a row when rerun at its own commit is recorded as a race instead

`tooling/red-main/red-main-revert.mjs` with its verdict in `tooling/red-main/red-main-verdict.mjs`, run by `.github/workflows/red-main-revert.yml`, tested in `tooling/red-main/red-main-revert.test.mjs`, `tooling/red-main/red-main-old-styles.test.mjs`, `tooling/red-main/red-main-verdict.test.mjs`, `tooling/red-main/red-main-green-rerun.test.mjs` and `tooling/red-main/red-main-race.test.mjs`.

Before a revert, the bot reruns a failed unit or script test at the last green commit, then up to three times at the red commit itself. Every rerun draws a property test with the red commit's seed, so a bad seed counts as an old fault and not as the new commit's. One rerun at the red commit that does not pass reverts the commit, also when it fails differently or cannot run. Three passes mean the first failure was chance: the bot reverts nothing, opens or comments on a `Race:` issue and says so on "main is red". A test file new since the last green commit is rerun only at the red one. A test that fails in a second red run is reverted without these reruns at the red commit, so a fault that fails only sometimes is caught on its second red.

An old-style red goes the same way: its reruns sweep every style. The revert, its commit message and the "main is red" notice add one sentence: the pull request ran House and Midnight and passed, the style the fault shows in, the line that reruns the first failure and `pnpm test:all-styles <file>`. A revert heals main in minutes, while a red main holds every `deploy` and hides every later regression.

Drill the live revert path with `gh workflow run red-main-revert.yml -f drill_sha=<full-sha>`. Pick a small docs-only commit from recent first-parent `main` whose changes still apply in reverse. Verify the PR author, the two workflow links, the closed PR and the deleted branch.

Drill the green rerun with `gh workflow run red-main-revert.yml --ref <branch> -f rerun_run=<red run id>`. It reverts, records and comments nothing.

A fast-check failure prints its seed and path; `AIRDESIGN_PROPERTY_REPLAY='{"seed":<seed>,"path":"<path>"}'` replays them (`tooling/shared/property-seed.mjs`).
