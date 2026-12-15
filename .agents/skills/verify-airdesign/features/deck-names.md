# Deck names, search and All decks

After: grid-view

`tests/browser/editor-page.spec.ts` and `tests/browser/editor-deck-name-follows-slide-one.spec.ts` hold renaming; `tests/browser/home.spec.ts` holds deck search and All decks; journey `deck-list-trash` renames a new deck; look states use `../look/renaming.mjs` and `../look/deck-listing.mjs`.

## Gotchas

- The browser's Back (`page.goBack()`) reloads the page. The editor's way back to Home is `link "Go to your decks"`.
- `context.unroute` needs the same function `context.route` got; a new arrow function removes nothing, and the abort stays.
