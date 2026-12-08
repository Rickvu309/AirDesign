# `pnpm prove --set MOVE` and `--set STORE` do not judge a change to the code that judges it

`selfEdit` in `.agents/skills/verify-airdesign/bin/prove-judges.mjs` prints the file, NOT PROVEN and exit 1 before any box runs when the diff from the fork point edits prove, `tooling/{regen,skiair,where,storm}`, a file their imports or named scripts reach, the bar check, the `ts-packwerk` or `skiair` pin or lock entry, a `package.json` script a box runs, or `packwerk.yml`'s cited list. A path a move rewrote is not an edit (`.agents/skills/verify-airdesign/bin/prove-judges.test.mjs`).
