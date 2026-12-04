# With no merge queue, `pnpm land` merges only on the `main` its recheck tested, and retries a bounded number of times

A moved head is refused, never merged. `scripts/land-recheck.test.mjs` holds this.
