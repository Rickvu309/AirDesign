# Code loads a workspace package's build by the package's name, and reads only what that package's source exports

`packageBuild` in `tooling/shared/package-build.mjs` is the one place that finds a build. The `package-reads` step (`tooling/source-checks/package-reads.mjs`) fails any other path into a `dist` and any name the package's source does not export. `tooling/source-checks/package-reads.test.mjs` holds it.
