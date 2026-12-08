# An opened or updated pull request runs the parts its diff reaches, and a reopened pull request selects every part

Selecting every part on reopen gives a fresh run a chance to test the original failure. `tooling/test-selection/ci-changes.test.mjs`, `tooling/ci/ci-parts.test.mjs`, `scripts/check-steps.test.mjs` and `scripts/metrics.test.mjs` hold it.
