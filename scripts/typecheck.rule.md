# Every TypeScript file the repo ships or tests is in a project `pnpm typecheck` builds

`scripts/typecheck.mjs` fails before `tsc` runs when a TypeScript file or `tsconfig*.json` in Git's working-tree list is outside every project it builds. `scripts/typecheck.test.mjs` holds it.
