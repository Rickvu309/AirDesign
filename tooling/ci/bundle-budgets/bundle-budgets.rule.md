# The deck view's gzip budget and the web build's shared chunk cap are measured before the push, the same number to the byte that CI's browser part measures

`pnpm gate` runs `pnpm bundle-budgets` right after its own build whenever the diff reaches `apps/web` or a package it depends on, and pays nothing otherwise: the measure reads `apps/web/dist` in about 0.1 s. `tests/browser/deck-view-bundle.spec.ts` and `tests/browser/font-layout.spec.ts` read the same numbers and the same measure from `tooling/ci/bundle-budgets/bundle-budgets.mjs`, so a local miss and a CI miss are one fault.

The build is deterministic: the commit stamp never reaches the deck view's chunks and gzip level 9 gives the same bytes on Node 24.22 and 24.24, so 25 heads that failed CI on 2026-12-11 measured CI's number exactly when built locally. The one gap is the tree: CI builds the pull request merged into main, so the measure says when `origin/main` has commits the branch lacks.

A miss prints the number, the limit, the bytes over, the modules that grew most against the merge base (read from the source maps of both builds) and `pnpm bundle-budgets --raise`, which writes the measured numbers into the file. A budget moves only in a reviewed commit that says why. `tooling/ci/bundle-budgets/bundle-budgets.test.mjs` holds the measure, the message and the gate lane.
