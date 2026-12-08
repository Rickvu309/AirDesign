# Checks on the doom core's writes, undo and agent runs

## doom

A person's step, undo and redo never land over an agent's write the person's view did not hold, and change only the properties they name. Leaves out the typing session, the undo stacks ([checks-undo-steps.md](checks-undo-steps.md)), runs side by side (doom-runs), compaction, and node creation, delete and reparent (`doom.property.test.ts`).

## doom-runs

A run writes only nodes no person wrote while it ran, and its undo takes back only that run's writes while they still show. Here the first run writes the text the person also writes. Leaves out a first run that writes the notes (doom-runs-notes), the undo of a second run, a run that writes twice (`packages/doom/src/history/invert-run.test.ts`), claims and compaction.

## doom-runs-notes

The same runs and rules as doom-runs, where the first run writes the slide's notes, which no person writes, so only the undo of that run protects them. Leaves out what doom-runs leaves out.

## Block undo

A compact undo of an inserted block and another tab's edit inside it never leave an orphan: one lands, the other is refused with a notice.

## Structure on Doom

No model: `apps/web/src/editor/children-keep-place.property.test.ts` holds that wrap, ungroup, move, undo and redo leave every layer where it showed. Leaves out auto layout and a drag into or out of a group.

## Read base

A guarded edit lands only right after the fold revision it read, and a retried `once` adds no row.

## follow-retry

An edit the tab keeps is sent again by the follow loop after a refused or lost read and a lost send, with nothing more from the person and no other tab's edit. Leaves out a refusal that halts sending, a cursor refusal's resync and a fold the tab cannot apply.
