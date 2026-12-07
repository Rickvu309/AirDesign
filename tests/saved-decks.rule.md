# A deck saved by older code opens, switches style and takes new words with today's code

`tests/saved-decks-1.test.ts` to `-3.test.ts` read every deck in `tests/fixtures/saved-decks/`. Each file is the gzipped storage form (`foldToJson`) of the decks one commit saved with every block placed from its sample, in each slide format, split into decks within Doom's limits. The file name is the commit's date and short hash.

For every deck the test fails when today's code cannot open it, paint it or save it back unchanged. For every block it fails when today's code refuses the props it was saved with, when a style switch leaves it unlike a fresh placement in the new style, when a changed prop that feeds a text layer leaves the old words on the slide, or when that change leaves a layer with a fill older code drew. Each failure names the block, the deck's date and what differed, and says whether a block placed today does the same.

Known failures are listed in `tests/fixtures/saved-decks/expected-faults.json`, each under a reason, and run as `it.fails`. A listed case that starts passing fails the test, so remove its line when its fix lands. A line that names no case in the corpus fails too.

To add a deck, run `node tests/saved-decks-record.mjs <commit>`. It checks out the commit under `~/tmp`, places every block that commit had with that commit's own code, writes the file here and removes the checkout. Then run `pnpm test:unit tests/saved-decks-`. A new failure goes into `expected-faults.json` only under a reason that names its cause.
