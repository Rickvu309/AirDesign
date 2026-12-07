# Connectors and diagrams

After: auto-layout-frame

`tests/browser/editor-line-ends.spec.ts` and `apps/web/src/editor/arrange-writes.test.ts` hold the behaviour; look states `connector-follow` and `connector-around` use the `connected` deck in `../look/doom-canvas.mjs`.

## Gotchas

- A line's `box` does not say where it paints when its ends sit on layers; the route does. Read where it paints from the canvas.
