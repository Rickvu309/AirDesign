# An opened or updated pull request runs the parts its diff reaches, a push to main the merge queue already passed at the same commit runs none, and every other run selects every part

The queue tests the exact commit it then puts on main, so the push run looks up that run and reuses its pass. A failed, unfinished or rerun queue run, another commit, or no answer from GitHub runs every part. `warm-caches.yml` keeps main's caches fresh, because a cache a queue run saves can't be read by a pull request.

Selecting every part on reopen gives a fresh run a chance to test the original failure. `tooling/test-selection/ci-changes.test.mjs`, `tooling/ci/ci-parts.test.mjs`, `tooling/check/check-steps.test.mjs` and `tooling/check/metrics.test.mjs` hold it.
