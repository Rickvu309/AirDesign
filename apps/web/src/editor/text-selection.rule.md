# A text action reads the selection the text editor holds now, never the last one it heard

The browser reports a selection change only through `selectionchange`, later, in a task of its own, so the text session's copy can trail by a keystroke. A repaint puts back the selection the editor held, not the session's copy. `tests/browser/editor-text-link-range.spec.ts` and `tests/browser/editor-text-format.spec.ts` move focus in the same task as the selection, and `tests/browser/editor-text-format-weight.spec.ts` delays `selectionchange` across a repaint; each fails without this.
