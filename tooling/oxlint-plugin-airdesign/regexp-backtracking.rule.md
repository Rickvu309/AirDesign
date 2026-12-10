# A pattern in code the API reaches has no two neighbouring parts that can match the same characters

`eslint-plugin-regexp`'s `no-super-linear-backtracking` runs through oxlint's JS plugins in the `lint` step, as an error on every folder the API reaches and off in tests and `testing` folders (`oxlintrc.json`). The plugin and oxlint are pinned to exact versions, because oxlint's JS plugins are not under semver; `eslint` itself is not installed (`pnpm-workspace.yaml` marks it an optional peer), as the plugin never imports it. `tooling/regex-bound/regex-bound.test.mjs` fails when the rule's folders differ from the API's reach.

The rule names simple cases only; `tooling/regex-bound/regex-bound.rule.md` checks every pattern.
