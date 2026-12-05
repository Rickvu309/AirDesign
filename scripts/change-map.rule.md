# A change runs every CI part it can affect, and a change the map cannot place runs everything

`scripts/change-map.mjs` turns changed paths into CI parts. Any `package.json`, the lockfile, CI config, the check runner, shared test setup, a path no part owns, an unreadable diff and `--full` run everything. `scripts/change-map.test.mjs` holds this.

A change to a file a spec names in `specs/<topic>/covers.json` runs `model-check` for that spec alone and the unit folders holding its replay, so a code change re-checks the model that covers it.
