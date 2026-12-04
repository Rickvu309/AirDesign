# Unit tests run with nothing built: a test reads sources, never a package's `dist`

`scripts/source-only.mjs` makes vitest refuse to load any `dist` file. `scripts/source-only.test.mjs` fails when a vitest project drops it.
