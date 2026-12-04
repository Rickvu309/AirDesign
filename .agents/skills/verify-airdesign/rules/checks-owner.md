# Checks on deck ownership

## owner

A tool call acts as its credential's account, and only that deck's owner acts on it. Known limit: `heldSince` in `apps/api/src/doom/doom-route.ts` registers the painter lease before ownership is checked, and the model does not cover it.
