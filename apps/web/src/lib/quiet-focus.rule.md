# A control rings only once Tab has moved focus

`apps/web/src/lib/quiet-focus.test.ts`, `tests/browser/deck-name-header.spec.ts`, `tests/browser/quiet-focus.spec.ts` and the look detector `stray-focus-edge` hold this. `tests/theme-tokens.test.ts` fails a component that quiets its own ring. Leave focus alone and the page decides. A panel Tab cannot reach (`tabindex="-1"`) never rings; an item an arrow key reaches still rings. Text fields keep their ring.
