# Test runs write measurements and `pnpm timings` updates the timing records

A test run leaves the tree clean. The `timings` step refuses a diff that changes a timing record beside any other file, except a new test's first timing and a moved test's key that keeps its seconds, which `ts-packwerk move` rewrites because the file is on `packwerk.yml`'s `cited` list. `scripts/timings.test.mjs`, `scripts/browser-timings.test.mjs` and `scripts/unit-shards.test.mjs` hold this.
