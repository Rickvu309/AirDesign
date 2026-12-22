# A block refuses only what it cannot draw correctly; a taste preference is a note the agent may ignore

A refusal throws away the agent's whole script, so a block throws `BlockPropertyError` only when its drawing would be wrong: data that is missing, of the wrong type or self-contradictory (pie shares that do not add to 100), a value that names nothing (a focus that is no label), a shape the parts cannot make (a pie of one part is a full turn with no arc), or a claim the reader would be misled by (a photo with no named person). Whether the block fits its box is never a count: the catalog's fit check refuses with field `box` and the measured reason, and the slide's layout findings report what lands.

Everything else is taste and goes through `advise(field, code, note)` from `packages/taste/src/tree/block-notes.ts`, in place of the throw, and the build carries on:

- `block-count`: more or fewer items than the block reads best with (pie past 5 parts, stat-strip outside 3 to 5, quote-wall outside 3 to 9).
- `block-words`: text longer than reads best (customer-quote past 43 words).
- `block-form`: content another block shows better, or a mix the block draws but a reader finds uneven (similar pie parts, several voices in one customer quote, photos for some quotes only).

The note leaves out the block name; `blockNotes` (`packages/taste/src/noted-blocks.ts`) prefixes `<block> <field>: `. It says what the agent gave against what reads best, then the fix, in the words of the `better-writing` skill: "7 parts are more than the 5 a pie reads well with. Combine the smallest parts as Other, placed last, or compare them in a bar block." The guidance and the prop's `type` keep the recommended range, and the prop's schema keeps only the hard cap. On a list prop, `min` and `max` are the recommended range; `deferMax: true` lets up to four times the count through (24 at least), past which no slide could hold it, and `least` lets fewer through. `pastMost`, beside `advise`, writes the note for a count past its range, and `limits: { most, across, advised: true }` turns the layer counts and link wording of the shared diagram layouts into notes.

A note is a promise that the block draws past it. Converting a throw means drawing the block past it and either seeing it lay out cleanly or seeing a physical check refuse it honestly. Extend the layout when the old cap was really a fit limit: quote-wall adds a fourth column past nine quotes so it stays three rows tall. Never delete a physics or data guard.

Notes reach the agent only as advisories from `findings()`, beside `figureProblems` in the deck check (`packages/agent/src/problems-answer.ts`), and from `findings({ kind: "block" })` on a draft. They never reach the edit's answer and never stop a script. `blockNoteCodes` feeds `advisoryCodes` (`packages/agent/src/advisories.ts`).

Each converted block's own test holds this for its block, such as `packages/taste/src/blocks/prove/pie/block.test.ts`. It wraps a draw in `notesOf` and expects the note, then draws past each note and expects no layout problems, or the `box` refusal where the content cannot fit. It keeps every remaining refusal pinned. `packages/agent/src/advisories.test.ts` holds the path from a block's note to `findings()`.
