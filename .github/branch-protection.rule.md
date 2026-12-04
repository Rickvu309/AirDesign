# `main` takes a commit only after a green `ci` and `bar` on its PR and a recheck on the current `main`, and every push to `main` runs all of `ci`, with a bot that reverts a red `main`

Branch protection requires `ci` and `bar` with `strict: false`; GitHub holds it, no repo test. The recheck is `scripts/premerge-recheck.rule.md` and the revert `scripts/red-main-revert.rule.md`. Rollback to the merge queue: `gh api -X PUT repos/Rickvu309/AirDesign/rulesets/26940915 -f enforcement=active`. `pnpm land` reads the queue from GitHub and queues again with no other change.
