# An edit never moves a layer under a frame it deleted earlier in the same edit, so the redo of its undo can land

`packages/doom/src/history/apply-edit.test.ts`, `packages/doom/src/intents/intent-edit.test.ts` and `packages/agent/src/edit-tool.test.ts` fail when such an edit lands; the last also checks the answer names the change and the earlier delete. A move into a frame an earlier edit deleted still lands, as an offline tab may send one, and so does a delete after the move in the same edit.
