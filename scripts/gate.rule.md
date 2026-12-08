# The gate picks its unit tests with the change map ci uses, always runs each changed file's own test, fills a seconds budget, and names what only ci runs

`scripts/gate.mjs`, held by `scripts/gate.test.mjs`, `scripts/gate-own-tests.test.mjs`, `scripts/gate-unit-failure.test.mjs` and `tooling/test-selection/selected-unit-tests.test.mjs`. Isolation makes the subset sound.
