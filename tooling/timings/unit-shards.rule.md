# Source runs shard their unit tests by recorded seconds, full or selected alike, and each selected file runs once

`tests/unit-seconds.json` holds the record; `pnpm timings` folds in the seconds each source shard of the newest passing ci run on main uploads (`tooling/timings/timings.rule.md`). `unit-shards.test.mjs`, `check-steps.test.mjs`, `change-map.test.mjs`, `ci-changes.test.mjs` and `metrics.test.mjs` hold the split.
