# An undo puts a layer back before it writes to it and deletes a layer after, so a step never refuses its own writes as `missing`

`invert` in `packages/doom/src/history/invert.ts` orders the writes. `NeverStuck` in `specs/undo-own-layer/UndoOwnLayer.tla`, `tests/undo-steps-replay.test.ts`, `packages/doom/src/history/invert.test.ts`, `packages/live/src/doom-undo-deleted-layer.test.ts` and `tests/browser/editor-undo-deleted-layer.spec.ts` hold it.
