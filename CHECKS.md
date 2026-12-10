# What enforces each rule

A rule that a check holds has its own file beside that check, named `<name>.rule.md`: a `# <rule>` line, then what holds it. `pnpm rules` prints them all as one table with each file, and `pnpm rules <word>` prints only the rules that name the word. A new check comes with its own `.rule.md`, so a change never edits a shared list.

This file holds only the rules that review holds: its rows say `review` first. The `rule-rows` step fails a row of a `| Rule | Enforced by |` table, here or in any other file, that a check holds, and names the `.rule.md` to write instead.

| Rule | Enforced by |
| --- | --- |
| Set new rules to `warn` in `tooling/check/check-steps.mjs` until they catch a real fault with no false stop | review |
| Extend before you build a parallel version, reduced motion shows the finished state | review |
| Copy: `better-writing` and current behavior | review |
| How agents work here | review |
| AirDesign has one semver version, the `version` in the root `package.json`. Most PRs leave it alone. Raise MINOR when a person or an agent can do something new, PATCH for a fix or polish worth telling people about, and MAJOR when a change could break an agent that worked, only after `1.0.0`; before `1.0.0` a breaking change raises MINOR. The agent that closes a program raises MINOR in its last PR | review |
| A picture, PDF or deck file in the tree is our own work or carries its source and licence in its folder's manifest (`tests/browser/fixtures/sample-pictures.json`); no screen of another product, page of an outside guide or deck, or consulting firm's material goes in, because the `firm-names` check cannot read a picture | review |
