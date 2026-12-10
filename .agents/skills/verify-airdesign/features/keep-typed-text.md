# Keep edits on the device and paint from it

After: deck-names

`packages/live/src/doom-deck.test.ts`, `device-account.test.ts` and `tests/browser/editor-offline-tabs.spec.ts` hold the queue, replay and account scoping; journey `tabs-offline` detaches a chart, undoes it offline beside a second tab's edits, and checks both tabs and the server agree.

## Gotchas

- `[data-editor-ready]` says the editor opened, not that every edit was saved. Poll `doomRoutes.open`.
- A deck opened from the device copy opens even when the server would refuse it; drive a refusal in a fresh context.
