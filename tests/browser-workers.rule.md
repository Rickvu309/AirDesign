# A local browser run uses at most 4 workers

`workerLimit` in `tests/browser-workers.ts` sets the count, and the `globalSetup` in `tests/browser/launch.ts` stops a larger `--workers` unless `AIRDESIGN_BROWSER_WORKERS` is set. ci keeps Playwright's default.
