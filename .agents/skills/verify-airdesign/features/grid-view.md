# Grid view

After: deck-view

`tests/browser/editor-slide-grid.spec.ts` and the `tests/browser/grid-*.spec.ts` specs hold the behaviour.

## Gotchas

- A test that goes offline routes `/doom/` requests to abort; `context.setOffline` does not stop the stack's forwarded requests.
