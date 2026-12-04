# Checks on the turn an undo leaves on a layer it leaves in place

## undo-turns

Run `pnpm check:specs undo-turns`.

Figma has no undo across tabs to copy, so AirDesign follows its rule that an undo never takes back another person's turn of a frame.

- `PutsBackWhereSeen`: a press that leaves the card where it sits takes off only the step's own change of its turn on the slide.
- `NeverCoversTheirs`: such a press never takes another writer's turn off the card or its frame.
- `NeverStuck`: every press takes its step off, so the next press reaches the step below.

Known gaps:

- After a reload, Undo on a run keeps the layer's turn; `invert-run.test.ts` pins this.
- When the press puts the box back whole and another writer turned the frame the step also turned, the card keeps the step's turn of that frame.
- A frame deleted before the step counts as unturned; one deleted after it counts where it stood.

Leaves out: deeper frames, flips and line ends (`standing-layers.test.ts`), a third press, and a person's own later move.
