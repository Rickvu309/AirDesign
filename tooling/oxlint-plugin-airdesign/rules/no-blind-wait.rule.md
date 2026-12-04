# A browser test waits on the app, never on the clock: it opens a deck through the `decks` fixture, and has no settled helper, raw `data-deck-ready` read, `waitForTimeout`, timer in a Promise, `test.setTimeout`, `test.slow` or retries

lint: `no-blind-wait` on `tests/browser/`, with `no-blind-wait.test.js`. A wait no event can replace is a kept wait, `keptWait(wait, { why, until, approval: keptWaitApproval })`, dated at most 92 days ahead. A file's kept-wait count lives in the rule's options in `tooling/oxlint-plugin-airdesign/oxlintrc.json`, so only a person who raises it adds one.
