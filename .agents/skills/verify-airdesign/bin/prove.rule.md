# `pnpm prove` never runs the full unit suite locally; it runs only `pnpm gate`'s 15-second budgeted unit subset in the small lane and leaves the rest to GitHub CI

`.agents/skills/verify-airdesign/bin/prove.mjs` delegates unit-test selection to `selectLocalUnitTests` in `tooling/gate/gate.mjs` and runs selected files via `tooling/test-selection/selected-unit-tests.mjs` on 2 workers in the small lane (`.agents/skills/verify-airdesign/bin/prove.test.mjs`)
