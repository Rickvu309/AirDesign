# A derived file is rebuilt by `pnpm regen`, never by hand, and `pnpm regen --check` fails while one is stale

`tooling/regen/generators.mjs` declares each derived file with the inputs it reads, its command and whether it is safe without a decision. A generator that needs a decision is listed with its reason and never run. `tooling/regen/engine.test.mjs`, `generators.test.mjs`, `feature-index.test.mjs`, `taste-catalog.test.mjs` and `regen.test.mjs` hold this; `tooling/regen/README.md` says how an agent uses it.
