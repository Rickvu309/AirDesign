# A pull request merges only after its exact head, merged with the newest main, passes the gate, so a clash with a commit main gained after ci ran shows before the merge

`pnpm land` runs `pnpm gate --all` on the head merged with main when main moved past the tested base (`tooling/land-recheck/premerge-recheck.mjs`, `tooling/land/merge-race.rule.md`). `premerge-recheck.test.mjs` and `land-recheck.test.mjs` hold it.

When the pull request touches `packages/taste/` and main gained a commit touching it after ci ran, the recheck also runs `packages/taste/src/verdict-ceiling.test.ts` on the merged tree, because the gate defers that test and a changed part size moves every drawing hash that uses it (`tooling/land-recheck/verdict-guard.mjs`, `verdict-guard.test.mjs`).

When the pull request touches what draws (`packages/taste/`, `packages/doom/`, `tooling/skiair/`, `skiair.config.mjs`) and main gained a commit touching it after ci ran, the recheck also runs `pnpm skiair:all` on the merged tree, because the gate draws only a small reach and gold accepted on the old main can differ from the merged drawing.
