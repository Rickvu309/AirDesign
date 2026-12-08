# On PRs the design scans run in a job per 200 states, `design-findings` judges all their reports, and other browser tests run in eight shards

`tooling/ci/design-shards.test.mjs` and `tooling/ci/ci-parts.test.mjs` hold the jobs.
