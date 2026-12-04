# Checks on undo and redo made offline

## undo-offline

Run `pnpm check:specs undo-offline`.

- `NeverLosesAStep`: online, every value the person's own step or turn wrote last can still be turned back.
- `NothingJumpsBack`: reconnecting moves no value on a standing layer that the other tab did not write.
- `Agreed`: online, the tab shows what the server holds.

The set-aside notice is only for an edit the person must make again; a turn whose writes all fall on deleted layers is taken off quietly, as the same press online answers `nothing`.

Leaves out: frames and moves (`turn-replay.test.ts`, `turn-replay-queued.test.ts`), refusals catching up cannot resolve, which still set the turn aside, a deck whose name does not follow the title yet, a queued turn after a reload, offline typing on a layer another tab deletes, and agent runs (`turn-replay.test.ts`).
