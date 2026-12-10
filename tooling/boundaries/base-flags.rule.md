# Every project `pnpm typecheck` builds keeps every flag `tsconfig.base.json` turns on

`looserThanBase` in `tooling/boundaries/typecheck.mjs` fails the typecheck step before `tsc` runs when a project that builds files has a base flag off, because it does not extend the base or overrides a flag. A flag added to the base reaches every folder. `tooling/boundaries/typecheck.test.mjs` holds it.
