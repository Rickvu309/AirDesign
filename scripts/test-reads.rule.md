# A test that reads a repo file by path runs when that file changes

`scripts/test-reads.mjs` scans each test for the repo paths it reads, and the change map runs that test when one changes. Vitest relates tests only through imports and never sees these reads. Write a test's paths so the scan sees them, relative to `import.meta.url` or from the repo root. The one exception is `readsTheScanMisses`: the quality cards tests read through helpers, so they run for any change under `packages/taste/src`, `packages/taste/files` or `packages/doom/src`. `scripts/test-reads.test.mjs` holds this.
