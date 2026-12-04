# The server measures a served face the way Chromium's canvas does, so its layout lands where the canvas paints, and names the texts it cannot measure

`apps/api/src/platform/font-metrics.test.ts` pins widths, fallbacks, failed downloads, the time budget and the face bounds. `apps/api/src/doom/unmeasured-answers.test.ts`, `apps/api/src/doom/layout-none-bake.test.ts`, `tests/browser/layout-agreement.spec.ts`, `tests/browser/editor-remove-auto-layout.spec.ts` and `tests/browser/font-layout.spec.ts` hold the unmeasured answers, the layout none refusals and agreement with the canvas.
