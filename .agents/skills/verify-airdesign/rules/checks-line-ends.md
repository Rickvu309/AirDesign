# Checks on a connector's ends across tabs

## line-ends

Across two tabs, no line end names a deleted shape, every delete lands, and an undo puts a freed end back on its shape. A freed end may land a few pixels from where the other tab saw it; the owner accepts that. Leaves out frames, an attached layer deeper inside a moved layer (`lost-ends.property.test.ts`, `freed-where-painted.property.test.ts`), a removal and undo queued together, and agent runs.

Known limits:

- A delete from a tab that missed a change to the line's other end writes over that end. Its undo, once the delete has landed, puts the other tab's end back.
- An end the deck frees, not the device, stays free when the delete is undone.
- The deck frees an end at the shape's stored box, not its solved auto layout box.
- A reopened tab sends its queued undo or redo without the per-end ownership the press read.

## line-end-batches

No server batch is refused or leaves a line on a shape off the deck, and the server's partial fold agrees with the whole deck's fold. Leaves out two tabs (`line-ends`), free points and hidden shapes.
