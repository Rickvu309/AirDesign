# A deck saved by older code opens unchanged, and a data change or a style switch does what was asked and nothing else

`full.test.ts` and `sample.test.ts` read every deck in `fixtures/`. Each file holds the storage form (`foldToJson`) of the decks one commit saved, with every block placed from its sample in each slide format. The file name is the commit's date and short hash. Each check compares a block with the same block before the action, never with a fresh placement.

- Opening: today's code reads the deck, paints every slide and saves back exactly what storage holds.
- Data change: the test changes one prop that feeds exactly one text layer, preferring a layer older code drew differently, and rebuilds the block on a copy of its own slide. It skips a prop when today's code would not show the new words. The new words must be on the slide. No other words may change and no layer may change its fill, except where a block placed today makes the same change for the same edit.
- Style switch: the whole deck switches to consulting. Every value bound to a variable the new style defines must take the new style's value, and a binding must not be dropped where a fresh placement in the new style keeps it. Every other value must be either what that layer showed before or what a fresh placement of the block, with the same props and box in the new style, draws at the same layer path. A layer with no twin at that path in the fresh placement cannot be judged.

A block whose saved drawing differs from today's fresh one is not a failure. Each data change case records `older` in its test meta so a run can count those blocks.

`expected-faults.json` maps each known failing case to the exact findings it gives. A listed case passes only when it gives those findings. A listed case that gives other findings or none fails, and so does an unlisted case with findings. Each finding starts with a kind from `judge.ts`. The cases register in `../testing/saved-decks.ts`. A line that names no case in the corpus fails too.

`sample.test.ts` covers the first wide deck of each date and fits the gate. `full.test.ts` covers the rest. CI runs both in the source shards whenever Doom or taste changes.

To add a deck, run `node tests/saved-decks-record.mjs <commit>`. It checks out the commit under `~/tmp`, places every block that commit had with that commit's own code, writes the file into `fixtures/` and removes the checkout.
