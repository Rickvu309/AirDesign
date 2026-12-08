# A change to what a deck can store moves the deck format with it

An open tab running older code refuses a deck that holds something it cannot read, and any edit that carries it. So every answer that carries a deck is stamped with `deckFormat`, and a tab whose own format is lower refuses that answer as `newer` before it reads it. The editor keeps its unsent edits on the device, waits for a quiet moment and reloads onto the new code, once per tab and version.

Each tab names its own format on every deck request (`x-airdesign-format`, or `format` in the chat deck view's body), and the API counts each request from an older tab as a `deck_client` event. A tab opened before the stamp existed cannot reload itself, so a change that raises the format waits until `pnpm older-clients` shows none.

`deck-format.test.ts` fingerprints `storedShape()`, which Doom derives from the readers it parses with: layer kinds, the props each accepts, and every key, kind, list bound and range inside a value. The fingerprint is kept per format, so a change to what a deck can store fails until the format moves in the same change and a new entry is added. An existing entry never changes; `deck-shapes-kept` refuses a change that edits one.
