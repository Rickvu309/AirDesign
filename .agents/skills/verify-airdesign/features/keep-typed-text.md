# Keep edits on the device and paint from it

After: deck-names

`packages/live/src/doom-deck.test.ts`, `device-account.test.ts` and `tests/browser/editor-offline-tabs.spec.ts` hold the queue, replay and account scoping; journey `tabs-offline` detaches a chart, undoes it offline beside a second tab's edits, and checks both tabs and the server agree.

## Gotchas

- `[data-editor-ready]` says the editor opened, not that every edit was saved. Poll `doomRoutes.open`.
- A deck the server refuses paints from the device copy until the server answers, then shows Deck not found and drops the copy (`tests/browser/editor-gone-deck.spec.ts`). Wait for Deck not found, not for the first paint.
