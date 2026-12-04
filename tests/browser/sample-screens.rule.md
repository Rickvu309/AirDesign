# A sample slide paints no line of text over another layer's words or fill

`tests/browser/sample-screens.spec.ts` holds it in Chromium, where words have their true width; the unit test in `apps/web/src/samples/sample-slides.test.ts` measures with stand-in widths and cannot.
