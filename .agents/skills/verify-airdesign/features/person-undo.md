# Undo and redo the person's edits

After: slide-commands

`packages/live/src/doom-deck.test.ts`, `doom-undo-chain.test.ts` and `doom-undo-run.test.ts` hold undo steps; browser specs such as `tests/browser/editor.spec.ts` undo through the keys; journey `calendar-undo` undoes and redoes an agent's calendar insert, which is a run, not a person's edit; journey `block-round-trip` undoes and redoes a person's recolour inside a block an agent placed and later changed; journey `chart-by-hand` recolours, retypes and resizes an agent's chart, lets the agent change its data, then walks Ctrl+Z back step by step.

## Gotchas

- Press Escape after typing so the next key, such as Delete or an arrow, acts on the layer.
- Wait for the screen to show the undo before you reload: the undo paints first and lands on the server after.
