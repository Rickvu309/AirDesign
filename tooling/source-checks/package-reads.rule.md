# Code loads a workspace package's build by the package's name, reads only what that package's source exports, and the server imports only built entries

`packageBuild` in `tooling/shared/package-build.mjs` is the one place that finds a build. The `package-reads` step (`tooling/source-checks/package-reads.mjs`) fails any other path into a `dist` and any name the package's source does not export. `tooling/source-checks/package-reads.test.mjs` holds it.

The self-host image holds each package's `dist` and not its `src`, so `@airdesign/api` and the packages it needs may not import an entry that points at source, such as `@airdesign/catalog/product-nouns`. The web app and its browser tests use that entry; the server imports the same names from `@airdesign/catalog`.
