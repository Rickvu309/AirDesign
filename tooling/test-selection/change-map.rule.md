# A change runs every CI part it can affect, and a change the map cannot place runs everything

`tooling/test-selection/change-map.mjs` turns changed paths into CI parts. Any `package.json`, the lockfile, CI config, the check runner, shared test setup, a path no part owns, an unreadable diff and `--full` run everything. `tooling/test-selection/change-map.test.mjs` holds this. A script and its test count the same in `scripts/` and in a `tooling/<tool>/` folder: a script test that reads a changed file turns on the script tests, and the gate picks the script tests a change reaches in either place (`tooling/gate/reached-script-tests.test.mjs`).

Resolving the repo root inside a workspace package does not import every config there. Explicit file references still count. `change-map-paths.test.mjs` checks both cases.

A change to a file a spec names in `specs/<topic>/covers.json` runs `model-check` for that spec alone and the unit folders holding its replay, so a code change re-checks the model that covers it.
