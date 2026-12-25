# Checks on the doom core's writes, undo and agent runs

## doom

A person's step, undo and redo never land over an agent's write the person's view did not hold, and change only the properties they name. Leaves out the typing session, the undo stacks ([checks-undo-steps.md](checks-undo-steps.md)), runs side by side (doom-runs), compaction, and node creation, delete and reparent (`doom.property.test.ts`).

## doom-runs

A run writes only nodes no person wrote while it ran, and its undo takes back only that run's writes while they still show. Here the first run writes the text the person also writes. Leaves out a first run that writes the notes (doom-runs-notes), the undo of a second run, a run that writes twice (`packages/doom/src/tests/invert-run.test.ts`), claims and compaction.

## run-guard-reopen

A tab that reopens with no saved copy folds the same run as the server. The open leaves out the deleted layers the tab does not hold, and the run still protects a layer a person deleted while it ran, so the tab reads that protection even for a layer it does not hold, keeps it when a person's undo discards a block placed during the run, and the run never brings the layer back. Leaves out the agent's own undo of the run (doom-runs) and two runs at once.

## doom-runs-notes

The same runs and rules as doom-runs, where the first run writes the slide's notes, which no person writes, so only the undo of that run protects them. Leaves out what doom-runs leaves out.

## Block undo

A compact undo of an inserted block and another tab's edit inside it never leave an orphan: one lands, the other is refused with a notice.

## deck-definitions

A block drawn from a definition the deck carries is always drawn from the version its origin names, and the deck never loses a definition a layer names. One tab replaces the definition while another changes the block's props, each possibly offline: the later send against a moved origin is refused as stale. Undo of the replace restores the block and the map exactly, or keeps the block whole at the new version when another tab redrew it since. Leaves out a definition that names another definition and the server's partial deck load.

## deck-values

A deck's own values change only through a write of their own cell, and once every send has landed every bound field shows the look the server holds. A behind tab's style switch, a values write from what its writer saw and an agent's slide size or value change land in any order; undo puts back only its own cell while its edit is still the last writer. A tab heals after a look edit lands: it sends the rebound writes for the server's look, guarded by the revision it read. Leaves out the tab's heal trigger and its three tries (the two-tab tests in `packages/live/src/doom-deck-look-race.test.ts`), and old code, which refuses a deck holding values.

## deck-values-open

A deck that opens with a bound field out of step, as a tab on old code or a heal cut short leaves it, ends with every bound field at the look the server holds: the tab that opens it owes a heal, beside a behind tab's style switch and a values write from what its writer saw, in any order. Leaves out the agent's change (deck-values), the pieces a large heal is cut into, a viewer, who never writes, and ten tabs opening at once (`packages/live/src/doom-deck-heal-open.test.ts`).

## hand-marks

A field set by hand inside a block drawn fresh carries its mark, and a redraw keeps a marked field and draws every other. A person's set, perhaps replayed after being offline, its undo and redo, an agent run and its undo, and another tab's style switch worked out from what it saw land in any order. A mark goes and comes with its field: an undo or redo never puts back a mark whose field another edit wrote since, so a field holds a hand value exactly when it is marked. Leaves out blocks saved before marks, which keep today's comparison for unmarked fields (`packages/doom/src/tests/hand-writes.test.ts`), sub-field marks of a box or text, and an undo that puts back a drawing the next redraw brings up to date.

## hand-resize

A person types over a printed number in a block drawn fresh and resizes the block, which marks its size and redraws it for the new size in the same step, then undoes and redoes both from one stack, while an agent sets a field inside it by hand and may undo its run, and another writer changes its data. The size and its mark agree, a fill holds a hand value exactly when it is marked, the block stays linked, a label prints its data unless it carries its typed mark, and a layer that follows the size alone is drawn for the size the block has. An undo puts back each cell the resize wrote that no one wrote since while that is still the whole drawing; once another writer redrew part of it, the undo puts back the size and draws the block again for today's data, and an undo that takes a typed label's mark off prints the label from today's data. Leaves out the resize's own drawing faults (`pnpm prove --block`), and the unlink a smaller resize writes today, which undo also takes back.

## run-undo-heal

An agent's run undo on the server puts back what the server held before the run's edits, then, under the same write lock, heals the layers that came back to the deck's look before anyone else writes: a style switch passed over them while they were deleted. A hand-set field stays as set and unbound, and the deck's own values win over the style. Leaves out the pieces the heal is cut into, each landing on the revision it was computed from (`packages/agent/src/undo-run-style.test.ts`), the block redo, which writes the look into the redo itself (`apps/api/src/undo-run-style.test.ts`), and a tab, which heals on its own (deck-values).

## run-redo

An outside agent's run is undone and redone from the editor or by the agent, while the person changes a layer the run also wrote, and an offline tab queues a redo. Undo leaves the person's later change as they made it and takes the rest back. Redo lands only when every cell the undo wrote still holds the undo's value, and brings back exactly what the undo took; otherwise it names the layer and changes nothing. A queued redo that meets a layer moved since it was read is refused as stale. After a redo the run record starts at the redo, so Undo works again. A queued undo that meets a moved deck is reworked (run-undo-rework), and redo of a block the undo discarded rebuilds it from its insert (`apps/api/src/undo-run-large.test.ts`).

## deck-define

Two agents save one block's definition at once, a tab places a block from the newest version it sees, offline, and one save is undone as an edit or as its whole run. Two saves never share a version: the one compiled against a moved origin or an entry holding another value is refused as stale, and a version number an undo or a later save removed is never picked again. A save drops every older version no block names after its redraws, and its undo puts them back. Every block is drawn from the version its origin names. A place never goes missing: it links to the version it saw, or lands as plain layers when an undo removed that version first. Undo restores every block and the map exactly, or keeps a version a block placed since still names. The replay also sends a refused save's entry alone, so an entry that holds another value is refused by its own guard. A save is one Doom change for every block it redraws within its budget, so one undo takes every block back.

## deck-remove

An agent removes a saved block once no layer on the deck uses it, while a person deletes its last layer, may undo the delete, and the layer is later removed for good; a tab places a copy offline and the name is saved again. Only a layer on the deck holds a version, because a tab does not hold deleted layers and a version a deleted layer held kept the server and the tabs apart. A removal frees every version no layer on the deck names, unless a block placed meanwhile names one, and its undo puts them back exactly. A delete undone after its version went brings the block back with its layers and no link to redraw. A place of a version since removed lands as plain layers. A later save picks a version number never used before. Two agents removing at once both land, and undoing both brings the block back: a removal of a version already gone changes nothing and takes no revision.

## deck-values-run

With no tab open, an agent's run that sets a deck's own value lands the value and every rebound write in one change, so every bound field shows the look the server holds after each landed change, with no heal. Two runs write one name, a person clears the values and presses Ctrl+Z, and a person switches the theme or an agent the slide size, in any order; `airdesign_undo_run` of either run and the Ctrl+Z put back the name only while their edit is still its last writer. Leaves out a writer that read an older fold (its rebound writes carry bases, so it is refused and reads again) and behind tabs, which `deck-values` holds.

## Structure on Doom

No model: `apps/web/src/editor/children-keep-place.property.test.ts` holds that wrap, ungroup, move, undo and redo leave every layer where it showed. Leaves out auto layout and a drag into or out of a group.

## stored-copy

Two tabs of one browser keep one copy of a deck on the device, each catching up by any number of edits and saving in any order, and either may freeze, close or reload before its save commits. The copy is always one revision, never moves back to an older one, and the person's edit is always either unsent on the device or in the copy, so an offline reload shows it. A tab that is behind leaves the copy; a tab that is ahead writes only the rows changed since the copy's revision. Leaves out a copy whose rows do not add up, a tab that opens the deck from the server, layers saved in another key order and an older app version (`packages/live/src/fold-rows-tabs.test.ts`), and the save's order against the page going away (`packages/live/src/device-pagehide.test.ts`).

## Read base

A guarded edit lands only right after the fold revision it read, and a retried `once` adds no row.

## follow-retry

An edit the tab keeps is sent again by the follow loop after a refused or lost read, a lost send and a connection that dies with no word, whether or not the server took the edit first, with nothing more from the person and no other tab's edit. A read on a dead connection ends too. Leaves out a refusal that halts sending, a cursor refusal's resync and a fold the tab cannot apply.

## next-edits

Run `pnpm check:specs next-edits`, then `tests/next-edits-replay.test.ts`, which walks every edge through a tab with waiting edits, another person and the server's own landing loop.

- `InOrder`: each edit lands once at most, and in the order the person made them, also when the server goes on landing a request the tab gave up on.
- `ToldNeverLands`: an edit the person was told was refused never lands.
- `OnlyStaleIsTold`: only words another person changed first are refused, whatever the server or the connection did.
- `NothingLost`: once nothing waits, every edit has landed or the person was told of it.

A tab puts the edits that wait behind the first in the same request only straight after an answer that says the server takes them and the catch-up behind it, so an older server never sees one and the first request after any pause holds one edit. A refusal of a request that held more than one edit decides nothing: the tab sends its first edit alone, and that answer decides. `pnpm storm --mix together` hunts with a server that takes them; the other mixes send one edit a request.

Leaves out an undo, a redo and an edit guarded by what it read, which the tab sends alone (`undo-behind`, `read-base`).

## newer-reload

A tab on older code stops at the first answer newer code stamped, before it reads the deck or an edit in it, and reloads only when no gesture, text edit, agent run or present mode is open and the device holds every unsent edit. It reloads once from a given code: a reload that brings back the same code says so once and stays. No edit is lost, a tab on current code never stops, and every edit lands once the new web bundle ships. Leaves out two tabs, lost answers (follow-retry) and a device that refuses a write.
