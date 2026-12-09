# A change to what a deck can store moves the deck format with it

An open tab running older code refuses a deck that holds something it cannot read, and any edit that carries it. So every answer that carries a deck is stamped with `stampedFormat`, and a tab refuses an answer stamped above its own `deckFormat` as `newer` before it reads it. The editor keeps its unsent edits on the device, waits for a quiet moment and reloads onto the new code, once per tab and version.

`deckFormat` is what this code reads; `stampedFormat` is what the server stamps, never above it. The web app and the API deploy side by side from the same commit, in either order, and either can fail or be rolled back alone. So the stamp rises only to a format that main's code already reads: `deck-shapes-kept` refuses a change whose `stampedFormat` is above `deckFormat` at its merge base.

Each tab names its own format on every deck request (`x-airdesign-format`, or `format` in the chat deck view's body), and the API counts each request from an older tab as a `deck_client` event. A tab opened before the stamp existed cannot reload itself, so writing a new shape waits until `pnpm older-clients` shows none.

`deck-format.test.ts` fingerprints `storedShape()`, which Doom derives from the readers it parses with: layer kinds, the props each accepts, and every key, kind, list bound and range inside a value. The fingerprint is kept per format, so a change to what a deck can store fails until the format moves in the same change and a new entry is added. An existing entry never changes; `deck-shapes-kept` refuses a change that edits one.

A new stored thing ships in three changes:

1. Raise `deckFormat` and teach every reader the new shape, while nothing in the product writes it and the stamp stays where it was. Tabs that load this code can read both formats; a tab from before the stamp keeps working because no deck holds the new thing yet.
2. Once production serves the first change from both the web app and the API (`node tooling/deploy/production-commit.mjs <its merge commit> web api`) and the production journey passed on it, raise `stampedFormat` alone. Open tabs on older code reload once onto readers that know it. Never roll the web app back below the first change after this lands.
3. Turn writing on, after `pnpm older-clients --below <the format that added the shape>` shows no rows, the stamp has been live for a full day, and a deck holding the new thing opens on the previous main through the test door.

Format 2 added a deck's own definitions: `definitions` on the deck layer and `v` on a block's `origin`, which only a `deck/` block may carry. Format 3 added a deck's own values: `values` on the deck layer, one `values.<name>` cell per variable name. Format 4 added marks of fields set by hand: `hand` on frame and shape layers, one `hand.<field>` cell per field, with `hand.block` on a block's root. The third changes of formats 2 and 3 have landed: an agent writes definitions with `define` and a deck's own values with `variables({ values })`, refused only when a name or value breaks the reader or the map passes 256 names or 16,384 bytes. Never revert either; to stop writing one, remove the write and keep the readers. Doom refuses a mark write unless a test door lands it (`applyMarking`), and that refusal is what format 4's third change removes.
