# A cropped picture keeps its aspect when it is resized, unless Control or Fn is held

`apps/web/src/editor/transform-drag.test.ts` fails when an ordinary resize stretches the box or changes the landed crop. `tests/browser/editor-crop.spec.ts` fails when that resize is not one undo.
