# Deck view

After: deck-list-trash

Journeys `deck-view`, `chat-deck-view` and `mobile-deck-view`, `../bin/verify-chat-deck-navigation.mjs` and `tests/browser/deck-view-bundle.spec.ts` hold the tab, the chat card, fullscreen and the bundle limit; the code lives in `apps/web/src/deck-view/` and `packages/mcp/src/deck-view.ts`.

## Gotchas

- Text shaping compiles WebAssembly, so a host whose `script-src` allows neither `'wasm-unsafe-eval'` nor `'unsafe-eval'` cannot shape text in the view. `chat-deck-view` allows only `'wasm-unsafe-eval'`, the narrower of the two.
- In a chat the view has no AirDesign cookie: it reads the deck only through the view tools, and images come through `airdesign_view_media` as `data:` URLs.
- A screenshot the server already holds at the slide's key is not painted again, so a journey that compares two painters must change the slide between them.
- Two chat views of one deck in one page are copies: only the one whose finished run has the highest `rev`, or the one a person picked since with Use this one, waits for edits, and the others show `[data-view-resting]`. A view told a deck without a `rev` stays out of this.
