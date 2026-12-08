# Checks on undoing a step that frames a layer

## undo-frames

Run `pnpm check:specs undo-frames`.

Where the card's own frame is deleted this copies Figma: an undo of framing the card does nothing, and their undo brings the frame back with the new frame and the card in it. Where a frame above is deleted, Ctrl+Z puts the card back into its frame and deletes the new one.

- `NeverLosesALayer`: a press never deletes a frame that a layer is left inside.
- `NeverLosesAStep`: a press that answers nothing takes off only a step whose every part is spent.
- `NeverCoversTheirs`: a turn never writes a parent the other tab wrote last.
- `NeverStuck`: every press takes a step off its stack.

Leaves out: a first step that drags the card (undo-frames-dragged), a frame held by a layer deeper inside it or by a landing into it (`undo-standing.property.test.ts`), nested-frame moves (undo-moves), a deleted card (undo-deleted-frames), the other tab's delete of X after the first press, the boxes the step writes (`invert.test.ts`), frames made around several layers, property writes, offline undo, and agent runs (`invert-run.test.ts`).

## undo-frames-dragged

Run `pnpm check:specs undo-frames-dragged`.

The same stacks and rules as undo-frames, where the person's first step drags the card into H, and the second drags it again or frames it.

- `NeverLosesALayer`, `NeverLosesAStep`, `NeverCoversTheirs` and `NeverStuck`: as in undo-frames.

Leaves out: what undo-frames leaves out, and a first step that frames the card (undo-frames).

## undo-deleted-frames

Run `pnpm check:specs undo-deleted-frames`.

Strict Figma would lose a card deleted from a frame whose parent another tab deletes; AirDesign puts the card back into its frame so their undo restores it, under the rule in `packages/doom/src/model/parent-landing.rule.md`.

- `NeverLosesALayer`: when the other tab brings back a frame, a card the person deleted comes back with it or a step still brings it back.
- `NeverDropsAVisibleEdit`: a press puts back the card's colour, size or words whatever happens to its move, unless someone changed them since.
- `NeverLosesAStep`: a press that answers nothing takes off only a step whose every part is spent.
- `NeverCoversTheirs`: a turn never writes the card's parent or colour when the other tab wrote it last.
- `NeverStuck`: every press takes a step off its stack, also when the tab heard of the delete only by reopening the deck, because the tab names the layers its steps name and the frames above them when it reopens.

Leaves out: a first step that paints the card (undo-deleted-frames-painted), a drag into G with H deleted, a delete met on a reopen after a press or before K is deleted (`doom-undo-deleted-layer.test.ts`), the other tab's delete of the card (undo-pending-moves), frames (undo-frames), nested moves (undo-moves), and agent runs (`invert-run.test.ts`).

## undo-deleted-frames-painted

Run `pnpm check:specs undo-deleted-frames-painted`.

The same stacks and rules as undo-deleted-frames, where the person's first step drags the card into H and paints it in the same edit, as one edit of an agent run can.

- `NeverLosesALayer`, `NeverDropsAVisibleEdit`, `NeverLosesAStep`, `NeverCoversTheirs` and `NeverStuck`: as in undo-deleted-frames.

Leaves out: what undo-deleted-frames leaves out, and a first step that paints nothing (undo-deleted-frames).

## undo-pending-moves

Run `pnpm check:specs undo-pending-moves`.

This copies Figma, where each Ctrl+Z takes back one step: the other tab deletes K and then P, and its two undos bring back P and then K.

- `OneStepAtATime`: an undo that brings P back shows K only when the delete of P hid it or an undo put K back since.
- `NeverLosesALayer`: when P comes back, a K the person deleted still has the person's step that brings it back.

Leaves out: an inverse delivered before the remote delete or after its undo, redo and frames above P (undo-deleted-frames), and agent runs; `packages/doom/src/model/parent-landing.test.ts` covers the landing cases.
