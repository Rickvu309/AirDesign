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
- `NoLinkOverSeenReshape`: an undo worked out after the tab saw another tab resize a layer inside the block it unlinked leaves the block unlinked, so no later redraw takes that resize away.
- `NoLinkOverReshape`: every undo after another tab's resize inside the block leaves it unlinked, also when the resize lands after the tab last caught up and before its undo lands, for example while the tab is offline. It fails when the server links the block as the undo was sent, as main did until the relink carried its read.
- `UndoTakesBack`: with no other tab in the way, the undo links the block again and puts the layer back.
- `DataLands`: with no other tab in the way and no such resize seen or landed, the data change lands.
- `KeepsResizeOverLink`: a resize another tab worked out while it still showed the block unlinked, landing after the person's undo linked it again, unlinks the block where it lands (`completedEdit`), so no data change redraws the resize away. It fails when the server lands the resize as sent.
- `ToldWhenRefused`: a data change that did not land was refused with a notice.
- `Agreed`: once the queue is empty, the tab shows what the server holds.

An undo sent after its step landed is worked out again from what the server held just before that step (`relayLanded` in `packages/live/src/turn-replay.ts`), and a queued edit that read the undo keeps its base only while the undo still writes the value it read (`releasedBases`). An undo links a block again only when nobody has since changed it in a way that detaches it (`linkKeptOff` in `packages/doom/src/history/link-back.ts`). The tab shows a queued edit with the base it will be sent with (`appliedOn`), so a data change the server will refuse does not show on top.

An undo that links a block again sends, as the link's base, the newest revision of the block it read that the server had confirmed (`blockRead` in `packages/doom/src/history/link-back.ts`, applied by `queueEditOn`). The server refuses that link as stale when a layer inside changed after it in a way that detaches the block (`relinkedOver`, called by `write` in `packages/doom/src/history/apply-edit.ts`), and the tab catches up and works the undo out again, which puts the layer back and leaves the block unlinked. A refused link costs one more send when the tab's own queued edits inside the block went first.

Leaves out: redo, the other tab's look and its other writes inside the block (`tests/block-links-tabs.test.ts`), and refusals other than a stale link.

## undo-behind

Run `pnpm check:specs undo-behind`, then `tests/undo-behind-replay.test.ts`, which walks every edge through a tab that is behind and another writer.

- `UndoPutsServerBack`: once everything has landed, the undo has put back the name the server held just before the rename landed, unless the other writer renamed after it. When the tab reopened and could not read what it missed, the undo writes nothing and the rename stays.
- `RenameLands`: the rename lands unless the other writer renamed after it.
- `ReworkEnds`: however often an edit lands while the queued undo is worked out again, it reruns at most three times.
- `Agreed`: once the tab has caught up with an empty queue, it shows what the server holds.

A tab learns what the server held before its step from the edits it catches up with (`relayLanded`), and when it cannot fold them and must reopen, from the layers it holds (`landedOnHeld`). When it learns its step landed by reopening the deck, it reads the edits it missed from the log before it takes the new copy (`reopenGap`). When it cannot read them, it marks the step unread (`markUnread`): Ctrl+Z on it says "Unable to undo" and writes nothing, and a queued undo is set aside. A queued undo is worked out again as soon as its step lands; when an edit lands while that runs, it runs again (`standOnly`), and after three reruns it runs once without a break.

Leaves out: redo, run undo (`packages/doom/src/tests/invert-run.test.ts`), refusals other than a stale base, and a queued edit that relied on a refused edit's detach (`packages/live/src/doom-undo-behind.test.ts`).

## undo-reload

Run `pnpm check:specs undo-reload`, then `tests/undo-reload-replay.test.ts`, which walks every edge through a page that reloads from the device's saved queue and another tab.

- `UndoPutsServerBack`: once the rename and its undo have landed, the undo has put back what the server held just before the rename, unless another tab renamed the layer after it. When the page could not know that, the undo is refused, the other tab's name stays and the person is told. The undo never writes over a name it did not know of.

A saved queue row of an undo keeps its press (`keptPress`); the page that reads it back puts the press into its memory again (`pressFrom`), marked as restored. A restored press reworks the undo only from what the server held just before the undone step: while every edit of the step still waits, the page learns it when the step lands; once the step has landed, it folds the server's log of the deck up to the step (`pressFromLog` in `packages/live/src/press-before.ts`). When it cannot read the log, the undo is sent as saved, as older tab code sends it, so the server refuses what is stale and the person sees the notice. A run undo and a redo keep no step, so after a reload they are always sent as saved. Older tab code reads the row and ignores the press.

Leaves out: run undo, redo, a crash that loses the last write to the device, and a reload in the moment between the step landing and the undo being worked out again in the same drain.

## queued-follow

Run `pnpm check:specs queued-follow`, then `tests/queued-follow-replay.test.ts`, which walks every edge through a tab whose data changes of one block wait and another tab.

- `ShowsWhatLands`: once the tab has caught up, it shows the data the server will hold when its waiting edits have landed.
- `LastLands`: with no other tab in the way, the person's last data change lands and nobody is told of a refusal.
- The person is told of a refusal only once the tab holds the edit that won (`Send` does both in one step), so saving again lands (`packages/live/src/doom-refused-retry.test.ts`).
- `Agreed`: once the queue is empty, the tab shows what the server holds.

The tab shows a waiting edit per field (`appliedOn`). A field whose base gives later edits their meaning, such as a block's link, its bindings or a layer's place, shows with the base it is sent with, so the tab shows what the server will hold. A base that names a waiting edit follows it to that edit's place in the view (`followedEdit`); without that, a second waiting data change leaves the screen whenever the tab catches up with an edit elsewhere. A value the person typed or picked, a compare-and-set field such as text or a fill, shows as theirs until the server answers, so their own words never blink out before the refusal notice. An undo or redo the tab works out again before it sends it shows on top (`reworks`).

Leaves out: undo and redo (`undo-behind`, `undo-reload`, `line-ends`).

## bound-tabs

Run `pnpm check:specs bound-tabs`, then `tests/bound-tabs-replay.test.ts`, which walks every edge through two tabs. The layer has two bound fields; the other tab may set or bind the first, or bind the second to another variable.

- `SetLands`: every set the person makes lands with their value and no binding, whatever binding the tab had read.
- `OtherKept`: only the other tab changes the second field's binding.
- `BoundShowsVariable`: a bound field shows its variable's value on the server, and in the tab once its queue is empty.
- `UndoKeepsTheirs`: once the other tab wrote the value, the person's undo never changes the value or binding it left.
- `UndoTakesBack`: unless the other tab wrote the first field, the undo puts back its value and binding.
- `Agreed`: once the queue is empty, the tab shows what the server holds.

A binding write is never refused. Where it lands (`boundInFold`), a field whose prop the same edit writes takes the binding the edit names, or loses its binding when the edit names none and changed its value; every other field keeps the server's binding. A binding write that names the base it read, and read the current one, or that comes with no value write and no base, is taken whole. An undo, worked out at once or again after a refusal, restores a field's binding only if nobody wrote that field since (`boundBack`).

Leaves out: style switches, which rebind every bound field in one edit, and redraws, which write the bindings of the fields they draw (`packages/doom/src/tests/bound-redraw.test.ts`, `packages/agent/src/execute-redraw-bindings.test.ts`, `packages/live/src/doom-deck-bound-redraw.test.ts`).

## run-undo-rework

Run `pnpm check:specs run-undo-rework`, then `tests/run-undo-rework-replay.test.ts`, which walks every edge through a tab while an agent's run keeps writing.

- `WholeRun`: a run marked undone holds none of its writes, the edits that landed after the press too.
- `UndoneRunIsOver`: a run a person undid takes no more writes from its agent.
- `ToldWhenSetAside`: an undo that did not land was set aside with a notice and changed nothing.
- `SetAsideAfterThreeReworks`: it is set aside only after 3 reworks, each refused because the run wrote again.

An Undo of a run carries the revision of the whole deck it read (`readBase`). When the server refuses it stale, or an edit it read was set aside, the tab catches up, reads the run again (`runUndoReworker` in `packages/live/src/run-undo-rework.ts`) and works the undo out in place at the head of its queue on what the server holds (`onStanding`), with the new revision as its base. The model fails when the undo lands without its base, when a rework reuses the run it first read, and with a 4th rework.

Leaves out: other tabs' writes inside the run's layers and the person's edits queued behind the undo (`packages/live/src/doom-run-undo-rework.test.ts`), a reload, which loses the press, so the undo is set aside with the same notice, and redo. The server's own run undo over MCP reads and lands under one lock on the deck row (`withDoomWrite`), so no edit lands between its read and its write.

## undo-keeps-link

Run `pnpm check:specs undo-keeps-link`, then `tests/undo-keeps-link-replay.test.ts`, which walks every edge through two tabs.

- `Drawn`: a linked chart shows its own data.
- `KeepsLink`: an undo of a data change, with nothing left changed inside the chart by anyone else, leaves it linked to the data it had.

An undo or redo worked out on a step decides the chart's link itself (`keepsLink` in `packages/doom/src/history/undo-keeps-link.ts`): when the chart was linked before the step and the undo puts back layers the server would otherwise unlink it for, or the step's link still stands because another writer put it back, the undo writes the link it had, unless a field inside the chart that a redraw would not keep now differs from before the step. The server then has nothing to complete. A chart that was unlinked before the step stays unlinked. The model fails when the undo writes the link back only while it is the link's last writer, as main did.

The server takes no write to a deleted chart, so an undo cannot put its link back. While a linked chart is deleted, an undo of its data change leaves the layers inside it too (`onStandingLayers` in `packages/doom/src/history/standing-layers.ts`), and the chart comes back with labels that match its data. `Drawn` fails when the undo puts those layers back, as main did.

Leaves out: the other tab undoing its unlink after the person's undo, redo, and a tab that has not caught up (`undo-link`).
