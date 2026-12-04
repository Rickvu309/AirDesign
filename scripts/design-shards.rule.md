# On PRs the design scans run in a job per 200 states, `design-findings` judges all their reports, and other browser tests run in eight shards

`scripts/design-shards.test.mjs` and `scripts/ci-parts.test.mjs` hold the jobs.
