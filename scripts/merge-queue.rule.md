# `pnpm land` reads from GitHub whether `main` has a merge queue, and arms auto-merge only when it does

Nobody sets a flag. With no queue, land switches off an armed auto-merge so GitHub cannot merge without the recheck. `scripts/merge-queue.test.mjs`, `scripts/land-follow.test.mjs`, `scripts/fresh-run.test.mjs` and `scripts/land-recheck.test.mjs` hold this.
