# A browser spec takes `test` from `./deck-test` or `./api-stack`, never from `@playwright/test`, so a failed test keeps the deck state

lint: `no-bare-test` on `tests/browser/*.spec.ts`, held by `tooling/oxlint-plugin-airdesign/rules/no-bare-test.test.js`. A spec keeps `expect` and the types from `@playwright/test`.
