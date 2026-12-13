# A PDF export puts each slide on its own 16:9 page, painted across the whole page, with embedded fonts and text a reader can copy

`pnpm check:pdf` exports the sample deck and fails on each of those faults; `tooling/pdf/pdf-check.test.mjs` holds them. It also compares the path scene of `tests/browser/path-parity.spec.ts` with the canvas, within `tests/browser/path-parity-score.ts`; `tests/path-parity-score.test.ts` holds the measures.

It also exports the technical icons of `tests/browser/editor-tech-icons.spec.ts` in their own colours and in `accent1`, and fails on a blank icon, a wrong main colour, or one tone where the icon draws three or more (a symbol may give one of its colours to the ground). `tests/icon-paint-score.test.ts` holds the measures.
