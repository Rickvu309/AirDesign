# Move and resize an element

After: navigate-zoom-pan

`tests/browser/editor.spec.ts`, `editor-transform.spec.ts`, `editor-arrange.spec.ts` and `editor-arrange-keys.spec.ts` hold select, move, resize, rotate, snap, duplicate, paste and nudge.

## Gotchas

- `slidePoint` in `tests/browser/editor-deck.ts` turns slide units into page pixels at any zoom, but it assumes a 1920-wide slide. A 4:3 deck is 1440 wide, so scale its points yourself.
- A press inside a text being edited places the caret; press Escape first, then drag.
