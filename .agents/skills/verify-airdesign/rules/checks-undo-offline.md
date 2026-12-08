# Checks on undo and redo made offline

## undo-offline

Run `pnpm check:specs undo-offline`.

- `NeverLosesAStep`: online, every value the person's own step or turn wrote last can still be turned back.
- `NothingJumpsBack`: reconnecting moves no value on a standing layer that the other tab did not write.
- `Agreed`: online, the tab shows what the server holds.

The set-aside notice is only for an edit the person must make again; a turn whose writes all fall on deleted layers is taken off quietly, as the same press online answers `nothing`.

Leaves out: frames and moves (`turn-replay.test.ts`, `turn-replay-queued.test.ts`), refusals catching up cannot resolve, which still set the turn aside, a deck whose name does not follow the title yet, a queued turn after a reload, offline typing on a layer another tab deletes, and agent runs (`turn-replay.test.ts`).

## undo-link

Run `pnpm check:specs undo-link`, then `tests/undo-link-replay.test.ts`, which walks every edge through two tabs.

- `NoLinkBack`: once everything has landed, a block another tab unlinked stays unlinked; no undo or data change of the person's links it again.
- `UndoTakesBack`: with no other tab in the way, the undo links the block again and puts the layer back.
- `DataLands`: with no other tab in the way, the data change lands.
- `ToldWhenRefused`: a data change that did not land was refused with a notice.
- `Agreed`: once the queue is empty, the tab shows what the server holds.

An undo sent after its step landed is worked out again from what the server held just before that step (`relayLanded` in `packages/live/src/turn-replay.ts`), and a queued edit that read the undo keeps its base only while the undo still writes the value it read (`releasedBases`).

Leaves out: redo, the other tab's look and its other writes inside the block (`tests/block-links-tabs.test.ts`), and refusals other than a stale link.
