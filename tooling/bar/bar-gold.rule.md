# A drawing gains a finding only with a reason in its gold and a countersign on the pull request

`bar` reads each changed `packages/taste/gold/**` file at the pull request's base and head (`tooling/bar/bar-gold.mjs`). A look whose findings hold one its base did not, a finding reworded or a new unit's first gold with any finding, lowers the bar: the check names the unit, the looks and the findings, and the pull request needs a countersign as any lowering does (`tooling/bar/bar.rule.md`). The gold must carry the reason: a look whose `by` is `no judge` or empty is refused outright, and no countersign passes it. Run `pnpm skiair:accept <unit> --by "<why the finding is intended>"`, or fix the drawing.

Findings are compared as skiair compares them, by code, place and message with order ignored, so a removed finding, a reorder or a change of data with the same findings lowers nothing. `tooling/bar/bar-gold.test.mjs` holds each case.
