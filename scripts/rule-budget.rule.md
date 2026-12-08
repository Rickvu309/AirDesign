# Lint rule code stays under 10 percent of product code

The `lint-rules` step (`budget` in `tooling/rules/bug-rule.mjs`) counts the non-test lines of `tooling/oxlint-plugin-airdesign` against `apps/` and `packages/`. A tool or check in its own `tooling/` folder, like a runner in `scripts/`, proves the product on real files and spends none of it (`tooling/rules/bug-rule.test.mjs`).
