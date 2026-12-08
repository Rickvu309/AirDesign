# No hand-kept list of what a folder holds: `pnpm typecheck` reads the root project, `apps/` and `packages/`, `pnpm test:tooling` reads `scripts/`, and the spec replay reads `specs/`

The `tsconfig-references` step of `pnpm check` fails when the root `tsconfig.json` lists references, or a built project depends on a package its references do not reach.
