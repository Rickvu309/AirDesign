# Start a deck and edit its text

`tests/browser/editor.spec.ts`, `editor-text.spec.ts`, `editor-text-format.spec.ts` and `home-describe-deck.spec.ts` hold new decks, text edits, formats and saves.

## Driving it with verify-airdesign

- In a scratch journey, `newDoomDeck` from `../bin/new-deck.mjs` opens a new deck. Double-click the title, press Ctrl/Cmd+A, type with `pressSequentially`, press Escape, then poll `post(doomRoutes.open, { deck }, cookie)` until the title node's `text.chars` holds the words.

## Gotchas

- Typing uses `pressSequentially` or `keyboard.type`; `fill` skips the editor's input path.
- The editor paints before the network. Poll `doomRoutes.open` after Escape before calling text saved.
