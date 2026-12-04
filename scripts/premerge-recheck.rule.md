# A pull request merges only after its exact head, merged with the newest main, passes the gate, so a clash with a commit main gained after ci ran shows before the merge

`pnpm land` runs `pnpm gate --all` on the head merged with main when main moved past the tested base (`scripts/premerge-recheck.mjs`, `scripts/merge-race.rule.md`). `premerge-recheck.test.mjs` and `land-recheck.test.mjs` hold it.
