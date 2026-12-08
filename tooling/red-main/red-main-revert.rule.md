# A red main is reverted by a machine, never for a race or an old fault: a certain red reverts the first red commit at once, a suspect red waits for a second red on the same test, and a test that also fails at the last green commit is recorded instead

`tooling/red-main/red-main-revert.mjs` with its verdict in `tooling/red-main/red-main-verdict.mjs`, run by `.github/workflows/red-main-revert.yml`, tested in `tooling/red-main/red-main-revert.test.mjs`, `tooling/red-main/red-main-verdict.test.mjs`, `tooling/red-main/red-main-green-rerun.test.mjs` and `tooling/red-main/red-main-race.test.mjs`.

Drill the live revert path with `gh workflow run red-main-revert.yml -f drill_sha=<full-sha>`. Pick a small docs-only commit from recent first-parent `main` whose changes still apply in reverse. Verify the PR author, the two workflow links, the closed PR and the deleted branch.

Drill the green rerun with `gh workflow run red-main-revert.yml --ref <branch> -f rerun_run=<red run id>`. It reverts, records and comments nothing.

A fast-check failure prints its seed and path; `AIRDESIGN_PROPERTY_REPLAY='{"seed":<seed>,"path":"<path>"}'` replays them (`tooling/shared/property-seed.mjs`).
