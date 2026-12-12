# Browser-only changes run the specs that reach them, and PDF runs for its inputs

The production journey owns `hosted-front.spec.ts`. Ordinary browser selections and full shards exclude it. `change-map-paths.test.mjs`, `change-map.test.mjs`, `ci-changes.test.mjs` and `check.test.mjs` hold the selection and execution.
