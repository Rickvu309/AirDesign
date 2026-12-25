# Following a finding's fix never raises another finding

`findings-follow.test.ts` builds every faulty slide in `findings-corpus/*.yml`, then for each finding it got, builds the slide again and applies exactly the call that finding's words name, and reads the findings again. The print worker answers with blank pictures (`printPlainly`), as no finding reads a print's pixels. It fails when:

- a finding appears on a layer or slide that had no finding of that kind before;
- an `empty-band` fix leaves a `body-gap` on its slide;
- the first finding comes back after following up to three fixes in a row, each of a finding the previous fix changed.

Each finding kind has an entry in its `follow` table: a function that turns the finding's words into a script, or the reason its words name no single call. A kind with neither fails the first test, so a new finding joins the sweep when it joins the `Finding` type.

A slide alone cannot show a deck finding such as `body-gap` or `source-moves`; the corpus holds decks of three or more slides for those.
