# On PRs the design scans run in one job per 400 states, which judges its own reports with `design-findings`, and other browser tests run in eight shards

`tooling/ci/design-shards.test.mjs` and `tooling/ci/ci-parts.test.mjs` hold the jobs.
