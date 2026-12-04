# Text names only code that exists: every repo path a doc, rule file, script, config, workflow or command cites, every file and name a spec covers, and every line the glossary allows

The `cited-paths` step (`scripts/cited-paths.mjs`) fails each citation of a file, folder or declaration the repo no longer has, with its file and line. Fixtures, ADRs, the red-main drill and the timing records that only `pnpm timings` writes are not read. `scripts/cited-paths.test.mjs` holds it.
