# Checks on deck ownership

## owner

A tool call acts as its credential's account, only the deck's owner and the people it was shared with act on it, and a can-view person only reads it. Known limit: `heldSince` in `apps/api/src/doom/doom-route.ts` registers the painter lease before ownership is checked, and the model does not cover it. Leaves out listing decks (`apps/api/src/deck-list-cursor.property.test.ts`) and a stale fold served from the deck cache (`apps/api/src/deck-cache.test.ts`).
