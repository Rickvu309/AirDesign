# Move and resize an element

After: navigate-zoom-pan

`tests/browser/editor.spec.ts`, `editor-transform.spec.ts`, `editor-arrange.spec.ts` and `editor-arrange-keys.spec.ts` hold select, move, resize, rotate, snap, duplicate, paste and nudge.

## Gotchas

- Slide units are 1920 to the slide's width: `slidePoint` in `tests/browser/editor-deck.ts` turns them into page pixels at any zoom.
- A press inside a text being edited places the caret; press Escape first, then drag.
