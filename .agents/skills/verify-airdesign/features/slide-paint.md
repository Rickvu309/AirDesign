# Slide paint

After: speaker-notes

`pnpm exec vitest run packages/render/src` holds each kind's paint; journeys `path-paint` and `path-seams` check paths on the canvas, filmstrip and PDF.

## Gotchas

- A screenshot shows the paint but not the places. Assert each `[data-slide-box] [data-node]` box against its saved `box`, then capture.
