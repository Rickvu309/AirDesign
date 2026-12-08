# A change to what a deck can store moves the deck format with it

An open tab running older code refuses a deck that holds something it cannot read, and any edit that carries it. So every answer that carries a deck is stamped with `deckFormat`, and a tab whose own format is lower refuses that answer as `newer` before it reads it. The editor keeps its unsent edits on the device, waits for a quiet moment and reloads onto the new code, once per tab and version.

Each tab names its own format on every deck request (`x-airdesign-format`, or `format` in the chat deck view's body), and the API counts each request from an older tab as a `deck_client` event. A tab opened before the stamp existed cannot reload itself, so a change that raises the format waits until `pnpm older-clients` shows none.

`deck-format.test.ts` fingerprints `storedShape()`, which Doom derives from the readers it parses with: layer kinds, the props each accepts, and every key, kind, list bound and range inside a value. The fingerprint is kept per format, so a change to what a deck can store fails until the format moves in the same change and a new entry is added. An existing entry never changes; `deck-shapes-kept` refuses a change that edits one.

A new stored thing ships in two halves. The first raises the format and teaches every reader the new shape, while nothing in the product writes it: tabs that know the stamp reload onto the readers, and a tab from before the stamp keeps working because no deck holds the new thing yet. The second half turns writing on. Before it lands, check in this order:

1. `pnpm older-clients` shows no rows for formats below the one that added the shape.
2. The readers' format has been on production for a full day, so every tab that reloads has reloaded.
3. A deck holding the new thing opens on the previous main through the test door, and the shape's own tests drive every reader with it.

Format 2 added a deck's own definitions: `definitions` on the deck layer and `v` on a block's `origin`. Doom refuses a definition write unless the test door lands it, and that refusal is what the second half removes.
