# The gate picks its unit tests with the change map ci uses, always runs each changed file's own test, fills a seconds budget, and names what only ci runs

`tooling/gate/gate.mjs`, held by `tooling/gate/gate.test.mjs`, `tooling/gate/gate-own-tests.test.mjs`, `tooling/gate/gate-unit-failure.test.mjs` and `tooling/test-selection/selected-unit-tests.test.mjs`. Isolation makes the subset sound.
