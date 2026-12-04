# CI uses an editor speed budget calibrated on hosted runners

`tests/browser/editor-speed.spec.ts` enforces the limits in `tests/browser/editor-speed-budget.ts`: the hosted ones when `CI=true` or `CI=1`, the local ones otherwise.
