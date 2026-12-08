# The editor owns no key while a show covers it

Every editor key handler asks `editorOwnsKey` first. `apps/web/src/editor/grid/editor-key-ownership.test.tsx` fails when a key reaches an editor handler while the frame is inert, and `tests/browser/grid-zoom.spec.ts` fails when Shift+0 or Shift+2 during a show moves the Grid camera.
