# A group's undo pressed before the tab has seen the other tab's nudge catches up, keeps the nudged box, and shows no notice; a two-tab browser spec waits until the tab that presses a key paints the other tab's edit

`packages/live/src/doom-undo-stray-box.test.ts` holds the undo. A read of the saved deck on the server shows only that the edit landed, not that the second tab has it. `tests/browser/editor-undo-deleted-layer.spec.ts` waits until both tabs paint the same layers.
