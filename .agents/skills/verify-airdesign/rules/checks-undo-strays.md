# Checks on undoing a step on a layer's place

## undo-strays

Run `pnpm check:specs undo-strays`.

- `PutsBackWhereSeen`: a press moves the card only by writing an x it owns, measured in the frame the card sits in.
- `NeverCoversTheirs`: a press writes over the other writer's x only to keep the card where it is seen.
- `NeverStuck`: every press takes a step off its stack.

Leaves out: deleted frames (undo-deleted-frames), the y axis and a frame's turn (unit and live tests hold them), a line's point ends (`lineLeftInPlace`), and a step that moves several layers.
