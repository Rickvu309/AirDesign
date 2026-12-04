# Journeys judge a PR before the merge

`ci` calls `.github/workflows/journeys.yml` on PRs and requires success or skipped. `scripts/change-map.test.mjs`, `scripts/journey-shards.test.mjs` and `scripts/ci-parts.test.mjs` hold the selection and workflow.
