# Checks on one device's undo and redo stacks

## undo-steps

Run `pnpm check:specs undo-steps`.

This copies Figma: an undo of your edit to a layer someone else deleted does nothing, and the next undo reaches the step below.

- `NeverStuck`: every press takes a step off its stack, so the next press reaches the step below.
- `NeverLosesAStep`: a press that answers nothing takes off only a step nothing of which still shows, and a turn that lands puts back every property the step replaced.
- `NeverCoversTheirs`: a turn never writes over a property the other tab wrote last.

Known gap: a write to a layer inside a deleted group is not refused, so its undo lands where no one sees it.

Leaves out: steps that make or delete their own layer (undo-own-layer), refusals other than `missing` (`doom-undo-steps.test.ts`), nested-frame moves (undo-moves), offline undo (undo-offline), the other tab restoring the layer after the step is gone (as in Figma, the step stays gone), the network and queue, multi-flush typing (`doom-undo-unchanged.test.ts`, `doom-undo-chain.test.ts`), and agent runs (doom-runs).

## undo-own-layer

Run `pnpm check:specs undo-own-layer`.

The same stacks and rules as undo-steps, where the person's step makes the title or types in it and deletes it in one edit. An undo puts the title back before it writes its text and deletes it last, so the step is never refused as `missing`.

- `NeverStuck`: a step that deletes its own layer never holds the steps under it.
- `NeverLosesAStep` and `NeverCoversTheirs`: as in undo-steps.

Leaves out: what undo-steps leaves out, and steps that write only standing layers (undo-steps).

## undo-moves

Run `pnpm check:specs undo-moves`.

This copies Figma for a deleted frame; for a frame that now sits inside the layer Figma has no rule, so the layer stays where it is.

- `NeverStuck`: every press takes a step off its stack.
- `NeverLosesAStep`: a press that answers nothing takes off only a spent step, and a turn that lands puts the layer back where it shows.
- `NeverCoversTheirs`: a turn never moves a layer the other tab moved last.

Leaves out: steps that move several layers (`invert.test.ts`), steps that make or delete a frame (undo-frames), the slide and F as drop targets, property writes (undo-steps), offline undo (undo-offline), and agent runs (`invert-run.test.ts`).

## picture-later

Run `pnpm check:specs picture-later`.

A studio figure's turn is saved at release with its picture marked waiting, and its print lands later as an edit that follows the turn.

- `TurnKept`: the deck holds the pose of the person's last act. A print never writes a pose, and an undo of a turn puts the pose back even after its print landed, because the print joins the turn's undo step.
- `PictureTrue`: a picture that does not wait shows the pose the deck holds.
- `StepsArePersons`: a print never makes an undo step of its own.
- `Settles`: once no print is in flight in an open editor, or after an editor opened later, no picture waits.

Leaves out: the live canvas the person sees while the print draws, more than one turn per tab, prints of other figures, and an editor that opens while this tab's print draws (it draws the waiting picture too, and this tab's undo of the turn then answers that someone changed it).
