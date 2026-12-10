# No text reader is slower than linear: no product pattern backtracks exponentially, and no pattern in code the API reaches backtracks polynomially unless `tests/regex-bound.json` holds it, and that held list only shrinks

`tests/regex-bound.test.ts` runs in the unit tests. It reads every regular expression literal and every `RegExp` call with literal text in `apps/*/src` and `packages/*/src` (tests and `testing` folders aside) with the syntax tree (`regex-sites.mjs` beside it), and asks `recheck` how each one backtracks, with a fixed seed and 60 s a pattern. Verdicts are kept by pattern text in the `checked` table of `tests/regex-bound.json`, so a pull request pays only for patterns that are new or changed (a cached run takes about 3 s; all 573 patterns about 20 s at 8 at a time). The code the API reaches is `apps/api/src` and every workspace package `apps/api/package.json` reaches, read from the manifests.

It fails on:

- an exponential pattern anywhere in product code;
- a polynomial pattern, or one `recheck` cannot decide, in code the API reaches and not held under its file in `held`;
- a `RegExp` call in code the API reaches whose text the reader cannot fold (it folds literals, `String.raw`, module constants and constant arrays joined with a literal), unless held, since nothing else would check it;
- a held entry that `origin/main`'s `held` does not have, so the list only shrinks.

Each failure names the file, line and pattern, the shape of the text that makes it backtrack (a prefix, the part repeated, a suffix, never a ready attack), and how to rewrite it. When the test says patterns were checked live, run `AIRDESIGN_REGEX_WRITE=1 pnpm test:unit tests/regex-bound.test.ts`: it rewrites the file with the new verdicts and drops held entries that were fixed or removed. A pattern fixed by another pull request leaves a stale held entry, which fails nothing.

`regex-bound.test.mjs` holds the reader, the verdict rules, the ceiling and the cache. The lint rule `regexp/no-super-linear-backtracking` (`tooling/oxlint-plugin-airdesign/regexp-backtracking.rule.md`) names the simple cases while the code is written; this test catches what it misses, such as the exponential SVG sniff of December 2026.
