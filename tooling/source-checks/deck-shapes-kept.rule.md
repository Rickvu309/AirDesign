# A deck format's stored shape never changes once it ships

The `deck-shapes-kept` step of `pnpm check` reads the `shapes` record in `packages/catalog/src/deck-format.test.ts` at the merge base with `origin/main` and at `HEAD`, and fails when a format the base held has a different fingerprint or none. A change to what a deck can store raises `deckFormat` and adds a line; it never edits one.

It also reads `deckFormat` and `stampedFormat` in `packages/catalog/src/deck-format.ts` at both commits, and fails when the head stamps a format above the one the base reads: the web app and the API deploy side by side, so a stamp the served web code cannot read stops every tab from saving. `tooling/source-checks/deck-shapes-kept.test.mjs` holds an edited line, a dropped line, an added one, and a stamp raised with or ahead of its readers.
