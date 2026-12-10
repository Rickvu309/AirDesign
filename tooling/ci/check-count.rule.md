# A pull request shows at most 20 checks

`tooling/ci/check-count.test.mjs` counts the rows every workflow that runs on a pull request adds, with the check matrix of a full run from the change map, and fails above 20. New work goes into an existing job as a step of its own name; a part that must not gate `ci` runs with `continue-on-error` and reports its failure by its own name through `tooling/ci/part-report.mjs`, which `pnpm where --ready` reads.
