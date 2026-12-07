# Deck list and Trash

After: open-edit-save

Journey `deck-list-trash` and `tests/browser/home.spec.ts` drive the list, Trash and Restore; `apps/api/src/deck-list-doom.test.ts` holds the server side.

## Driving it with verify-airdesign

- **Empty Trash.** Not in the journey. In a scratch journey move a deck to Trash, open `/trash`, click `Empty Trash`, then `Delete for good`. `deckRoutes.list` has the deck nowhere and `doomRoutes.open` refuses it.
- **Signed out.** Not in the journey. The stack builds for production, so the redirect goes to `https://airdesign.app/sign-in?next=%2F`, which the kit answers with a stand-in page. Assert the URL.

## Gotchas

- With more than one deck, scope a card's buttons to `[data-deck="<id>"]`.
- `Edited just now` holds only right after the edit. Assert names and server state, not times.
- The `Undo` toast disappears after a few seconds. Click it at once.
