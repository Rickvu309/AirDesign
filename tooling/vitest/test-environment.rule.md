# A test starts without the variables that pick a repository or a provider, so it gives one answer in an agent shell, a person shell and ci

`tooling/vitest/test-environment.mjs` names them. `tooling/vitest/test-environment.test.mjs` and `tests/clean-environment.test.ts` fail when a vitest project, the script runner or the browser launch keeps them.
