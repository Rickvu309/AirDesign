# Journeys judge a PR before the merge

`ci` calls `.github/workflows/journeys.yml` on PRs and requires success or skipped. The workflow keeps manual dispatch and has no push trigger. `tooling/test-selection/change-map.test.mjs`, `tooling/timings/journey-shards.test.mjs` and `tooling/ci/ci-parts.test.mjs` hold the selection and workflow.
