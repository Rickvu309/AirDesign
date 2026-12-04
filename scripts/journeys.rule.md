# Journeys judge a PR before the merge

`ci` calls `.github/workflows/journeys.yml` on PRs and in the merge queue when there is one, and requires success or skipped. The workflow keeps manual dispatch and has no push trigger. `scripts/change-map.test.mjs`, `scripts/journey-shards.test.mjs` and `scripts/ci-parts.test.mjs` hold the selection and workflow.
