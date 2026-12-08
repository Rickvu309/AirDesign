# A test that fails in the gate and passes alone has a race: never pushed if the branch changes it, pushed only once recorded as an issue if not

`judgeCheck` in `tooling/land/land-check.mjs` reruns each failed file alone; `recordRace` in `tooling/fresh-run/race-issue.mjs` records the race (`tooling/fresh-run/race-issue.rule.md`). `tooling/land/land-check.test.mjs` holds it.
