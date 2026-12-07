# The real edit path keeps every storm rule under seeded orderings and faults

`pnpm storm` drives `packages/live` and `packages/doom` through `tests/storm/storm.ts` and checks the rules in `tests/storm/rules.ts`; the `storm` step in `scripts/check-steps.mjs` runs it on ci with the source part and in the gate when `packages/live` or `packages/doom` changes. A seed that once found a fault stays as a test in `tests/storm/storm.test.ts`. `tests/storm/rules.test.ts`, `tests/storm/storm.test.ts`, `tooling/storm/storm.test.mjs` and `tooling/storm/shrink.test.mjs` hold the tool.
