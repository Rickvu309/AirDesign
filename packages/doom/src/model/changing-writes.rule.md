# An edit carries only the writes that change the deck, so a value set again makes no undo step and never lands over another writer's change

`changingWrites` in `packages/doom/src/model/changing-writes.ts` filters every person's and agent's writes; undo and redo do not use it. A caller never needs its own empty or same-value guard before `push`. `packages/doom/src/model/changing-writes.test.ts`, `packages/live/src/doom-undo-unchanged.test.ts`, `packages/doom/src/intents/intent-edit.test.ts` and `packages/agent/src/tools.test.ts` hold it.
