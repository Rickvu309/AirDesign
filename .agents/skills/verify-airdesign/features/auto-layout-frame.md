# Auto layout frames

After: group-elements

`tests/browser/editor-design.spec.ts`, `tests/browser/editor-remove-auto-layout.spec.ts` and `packages/doom/src/intents/intent-layout.test.ts` hold the behaviour; look states `frame-*` open `autoRow` or `nestedFrames` from `../look/doom-canvas.mjs`.

## Gotchas

- A frame's `box` is its own place in its parent. With auto layout its children's places come from the solve (`packages/doom/src/layout/solve-layout.ts`), so read them from the canvas, not from their stored `box`.
