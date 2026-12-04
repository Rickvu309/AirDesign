# Full source runs and large PR selections shard unit tests by recorded seconds, and each selected file runs once

`tests/unit-seconds.json` holds the record; `pnpm timings` folds in local measurements (`scripts/timings.rule.md`). `unit-shards.test.mjs`, `check-steps.test.mjs`, `change-map.test.mjs`, `ci-changes.test.mjs` and `metrics.test.mjs` hold the split.
