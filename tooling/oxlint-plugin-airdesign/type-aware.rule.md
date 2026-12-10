# Product code awaits or marks every promise, and a switch with no default names every member of its union

The `lint` step runs a second oxlint pass with `--type-aware` (`oxlint-tsgolint`, pinned exactly with oxlint) and `type-aware.json`, over `apps/*/src` and `packages/*/src` outside tests and `testing` folders:

- `typescript/no-floating-promises`: a promise is awaited, returned, given a rejection handler, or marked fire-and-forget with `void`.
- `typescript/switch-exhaustiveness-check` with `considerDefaultExhaustiveForUnions`: a switch over a union with no `default` lists every member, so a member added later is not skipped in silence. A `default` counts as handling the rest; the switches in product code that rely on one (refusal kinds, gestures, activity events) do so on purpose, several through a typed `Record` lookup.

On CI, and with `pnpm lint --all`, the pass covers every product file (about 18 s at load 41 on 48 cores). Locally, as the gate runs it, it covers only product files changed since `origin/main`, which costs about 6.5 s beside the other lint passes; a change that makes an unchanged file fail (a new union member) is caught by CI. `lint-tree.test.js` holds both rules and the scoping.
