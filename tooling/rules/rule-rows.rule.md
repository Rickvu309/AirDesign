# A rule a check holds lives in a `.rule.md` beside that check, never as a row of a shared rule table

The `rule-rows` step fails a new rule-table row not held by `review` and names the `.rule.md` to write (`tooling/rules/rule-rows.test.mjs`). `pnpm rules` prints every rule file as one table.
