# Every file sits in a pack, and no pack adds a public name or grows past its line headroom without an edit to its pack.yml

`scripts/packs-check.mjs` runs `ts-packwerk check` in the `package-boundaries` step, with `homes: true` in `packwerk.yml`.

- home: a file no `pack.yml` holds fails with where it could go. The files that stay homeless, the root's own config and docs, are listed in `packwerk_todo.yml`, which only shrinks.
- budgets: every pack sets `max_public_names` at its count of public names, so a new public name is always an edit to its `pack.yml`. Every pack but `packages/taste`, where blocks and parts land, also sets `max_lines` at its non-test lines plus 10%, rounded up to the next 100, so ordinary work fits and only a pack that grows by a tenth meets the limit. When a real feature needs more lines than that, raise `max_lines` in that pack's `pack.yml` in the same pull request and say why in its body.
- todos: `metadata.todo_ceiling` in `packwerk.yml` is the count of `pack_todo.yml` entries and homeless files together; `scripts/todo-ceiling.mjs` refuses a rise above `origin/main`.

`scripts/packs-check.test.mjs` and `scripts/todo-ceiling.test.mjs` hold it.
