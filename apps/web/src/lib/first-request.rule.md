# Described words, the opening deck and unsent words to Aira stay in memory when session storage is missing

`apps/web/src/lib/first-request.test.ts` keeps the described words and the opening deck when `sessionStorage` throws, and still reads a reload from storage, unsent words to Aira included. Node 24, which `package.json` and CI run, has no `sessionStorage`. A note kept only there is dropped, and `apps/web/src/decks/discard-opening.test.ts` then forgets the deck it should try again. The same test keeps a blank file while words wait in it, or once somebody asked Aira about it.
