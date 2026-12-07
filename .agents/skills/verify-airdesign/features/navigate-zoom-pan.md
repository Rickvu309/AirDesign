# Zoom and pan the slide

After: keep-typed-text

`tests/browser/editor-view.spec.ts` holds the zoom keys, wheel zoom and panning; `editor-page.spec.ts` holds the zoom menu.

## Gotchas

- Read `[data-zoom-readout]`, not the slide's box, to know the zoom.
