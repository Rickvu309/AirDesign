# A parent write lands on a deleted node only when its base is that node's parent rev, the delete

`parentLanding` in `packages/doom/src/model/parent-landing.ts` is the only judge. `packages/doom/src/tests/parent-landing.test.ts` and `packages/live/src/doom-undo-steps.test.ts` hold it.
