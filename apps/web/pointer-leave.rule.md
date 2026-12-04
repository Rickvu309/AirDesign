# A hover ends on the native pointerleave, never on React's onPointerLeave

lint: `apps/web/.oxlintrc.json` fails `onPointerLeave` or `onMouseLeave` on a DOM element in `apps/web/src`, and its message says why. `tests/browser/editor-select.spec.ts` fails when the hover stays after the text editor closes under the pointer.
