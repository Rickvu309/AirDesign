# A named face and the bold flag paint as one weight

`paintedFace` in `packages/doom/src/model/painted-face.ts` is the only reading. `packages/doom/src/model/painted-face.test.ts` and `tests/browser/editor-text-weight.spec.ts` fail when face, weight and flag disagree; `apps/web/src/text-weight-rule.test.ts` fails when other code compares a text style's weight.
