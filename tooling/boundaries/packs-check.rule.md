# Every file has a home in a pack, and each pack's door and size stay within the budgets in its pack.yml

`tooling/boundaries/packs-check.mjs` runs `ts-packwerk check` in the `package-boundaries` step, with `homes: true` in `packwerk.yml`. It also writes `test-results/packs.md`, the page that draws every pack, and fails when that page cannot be built. Git ignores the page and the layout of `docs/pack.yml` refuses a committed one, so two pull requests never conflict in it; CI keeps it as the `packs` download.

- home: a file no nested `pack.yml` holds belongs to the root `pack.yml`, whose `layout` names each file allowed outside a pack, so any other file fails `layout` with where it could go. A config file a tool needs at the root, or in a dot folder such as `.railway`, gets one line in that `layout` in the same pull request; ordinary source goes in a pack, as `ts-packwerk where <file>` says.
- `max_public_names` caps how many names a pack's door exports, so a pack's surface grows only on purpose and in sight.
- `max_lines` caps a pack's non-test lines, so a pack that keeps growing meets a limit that asks whether it should split.
- unit: a pack's `units` folders, such as taste's blocks and parts, may not import each other. A pack says where shared code goes under `metadata.unit_advice`, and this check adds it to the tool's message; taste points a block at its families.
- `budget_headroom: 0.1` in `packwerk.yml` makes ts-packwerk name each raise about 10% above the count, `max_lines` rounded up to the next 10, and fail `budget_drift` when a limit is below its count, equal to it, or more than 25% above it (and more than 2 above that). A limit below the count is described as sitting below it, and one equal to the count as sitting at it. This check prints that finding as ts-packwerk wrote it. When a real feature needs more room, set the number in that pack's `pack.yml` to the one the message names and say why in the pull request body. Do not shrink another pack's door to make room.
- Doom's door, `packages/doom/src/index.ts`, is generated: add or remove a name under the `door:` entry in `packages/doom/pack.yml`, then run `pnpm regen`. Never edit the door file by hand.
- todos: `metadata.todo_ceiling` in `packwerk.yml` is the count of `pack_todo.yml` entries and `packwerk_todo.yml` homeless files together; `tooling/boundaries/todo-ceiling.mjs` refuses a rise above `origin/main`, so the list only shrinks.

`tooling/boundaries/packs-check.test.mjs` and `tooling/boundaries/todo-ceiling.test.mjs` hold it.
