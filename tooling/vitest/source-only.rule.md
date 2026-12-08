# Unit tests run with nothing built: a test reads sources, never a package's `dist`

`tooling/vitest/source-only.mjs` makes vitest refuse to load any `dist` file. `tooling/vitest/source-only.test.mjs` fails when a vitest project drops it.
