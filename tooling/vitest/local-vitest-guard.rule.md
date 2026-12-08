# Local Vitest runs stay targeted (at most 6 files, no folder or full-suite sweeps, at most 4 workers, no local bypass) so GitHub CI runs the full unit suite

`tooling/vitest/local-vitest-guard.mjs` runs from `vitest.config.mts`, capping local `maxWorkers` to 4 and refusing unfiltered, folder-wide, or over-6-file CLI Vitest runs unless running on GitHub Actions CI (`CI` + `GITHUB_ACTIONS`), while leaving `vitest list` and programmatic `tooling/test-selection/selected-unit-tests.mjs` open (`tooling/vitest/local-vitest-guard.test.mjs`)
