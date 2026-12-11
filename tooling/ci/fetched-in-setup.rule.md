# CI fetches its tools and fonts in setup from a cache keyed by machine, and a fetch that fails is named as not the change's

The source job keeps actionlint in the runner cache under a key naming the system, the architecture and `tooling/ci/actionlint.mjs` (which pins the version and checksum), so a hit makes no network call. When the fetch fails, the script prints `<tool> <version> could not be fetched (<why>) by <script>: this is not a verdict on the change.`, and `pnpm where` and `pnpm land` read that line: land takes its one fresh run for it unless the pull request edits the script, and records no race.

The `playwright` action shelves every font the browser specs, journeys and API tests paint with right after it restores the font shelf, so a test reads the shelf and never waits on a font host; a font that cannot be fetched fails setup in seconds with its family's name. `tooling/ci/fetched-in-setup.test.mjs` holds both.
