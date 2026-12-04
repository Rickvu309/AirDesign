# Local Vitest runs stay targeted (at most 6 files, no folder or full-suite sweeps, at most 4 workers) so GitHub CI runs the full unit suite

`scripts/local-vitest-guard.mjs` runs from `vitest.config.mts`, capping local `maxWorkers` to 4 and refusing unfiltered, folder-wide, or over-6-file CLI Vitest runs off CI while leaving `CI=true`, `vitest list`, programmatic `scripts/selected-unit-tests.mjs`, and `AIRDESIGN_ALLOW_FULL_UNIT=1` open (`scripts/local-vitest-guard.test.mjs`)
