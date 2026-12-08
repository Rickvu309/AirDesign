# A block name that shipped keeps its line in names.json

The `block-names-kept` step of `pnpm check` reads `packages/taste/files/blocks/names.json` at the merge base with `origin/main` and at `HEAD`, and fails when a name the base held is gone. A rename keeps the old line pointing at the new name; a retired block keeps its line at `null`. `tooling/source-checks/block-names-kept.test.mjs` holds a deleted line, a rename and a retirement.
