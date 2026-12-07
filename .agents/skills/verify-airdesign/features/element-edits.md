# Add a text layer and delete a layer

After: canvas-select

`tests/browser/editor-text.spec.ts` and `tests/browser/editor.spec.ts` hold placing, editing, emptying and deleting.

## Gotchas

- Delete inside the text deletes characters. Press Escape first so the layer has focus.
- Count painted layers inside `[data-slide-box]`; the slide strip's thumbnails paint them too.
- Wait for `[data-text-editor]` to be focused before typing into a new layer.
