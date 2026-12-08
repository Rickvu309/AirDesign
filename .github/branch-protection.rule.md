# `main` takes a commit only after a green `ci` and `bar` on its PR and a recheck on the current `main`, and every push to `main` runs all of `ci`, with a bot that reverts a red `main`

Branch protection requires `ci` and `bar` with `strict: false`; GitHub holds it, no repo test. The recheck is `tooling/land-recheck/premerge-recheck.rule.md` and the revert `tooling/red-main/red-main-revert.rule.md`. The merge queue code was removed; a return to the queue restores it from git history before setting ruleset 26940915 active.
