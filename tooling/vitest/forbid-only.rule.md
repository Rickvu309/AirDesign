# A committed `.only` fails ci instead of silently skipping every other test

A local run may still focus one test. `tooling/vitest/forbid-only.test.mjs` loads `vitest.config.mts` and `playwright.config.ts` with `CI` set and unset and fails when either setting is dropped
