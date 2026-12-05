# With no merge queue, `pnpm land` merges only on the `main` its recheck tested, and retries a bounded number of times

A moved head is refused, never merged. An armed auto-merge is switched off first, so GitHub cannot merge without the recheck. `scripts/land-recheck.test.mjs` and `scripts/land-follow.test.mjs` hold this.
