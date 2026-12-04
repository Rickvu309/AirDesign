# Only a test imports test support

lint: `no-testing-import` on every non-test file under `apps/` and `packages/`, with `no-testing-import.test.js`. Product code that reaches test support hides in two blind spots: `ts-packwerk` allows every import inside one pack, and `pnpm dead-code` counts a `/testing/` path as test support, so the reference looks clean while it ships.
