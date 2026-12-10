# regen

One command rebuilds every derived file a change made stale. Run it before `pnpm land`.

```sh
pnpm regen                 # run each safe generator whose inputs changed since origin/main
pnpm regen --check         # write nothing, list every stale derived file, exit 1 if any
pnpm regen --all           # run every safe generator
pnpm regen --only <name>   # run one
pnpm regen --dry-run       # what a plain run would fix, writing nothing
pnpm regen --base <ref>    # compare with another ref than origin/main
pnpm regen --json          # the same answer as one JSON document on stdout, an error included
```

Run it from the repo root. pnpm looks for a script in the nearest `package.json`, and only the root one has `regen`; from a package folder, run `pnpm -w regen`.

Exit 0: nothing is left to do. Exit 1: something is stale, failed or waits on a decision; each line names the file, why, and the command. Exit 2: a usage or setup mistake, with one line.

pnpm runs its own install before a script, so a lockfile that does not match a `package.json` is rewritten by pnpm before `regen --check` starts, and `--check` cannot prevent that.

A plain run twice changes nothing the second time. `--check` reads every generator whatever changed, so a file that was already stale on `origin/main` shows there and not in a plain run.

## What it covers

Each generator lives in `generators.mjs` with its `writes`, `inputs`, `command`, `safe`, the `check` step it pairs with in `tooling/check/check-steps.mjs`, and `needs` (generators that run first).

| Generator          | Writes                                                                          | Safe                                                     |
| ------------------ | ------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `packs-page`       | `docs/packs.md`                                                                 | yes                                                      |
| `doors`            | each door a `pack.yml` declares under `door:`                                   | yes                                                      |
| `todo-ceiling`     | `metadata.todo_ceiling` in `packwerk.yml`                                       | yes to lower it, a decision to raise it                  |
| `feature-index`    | the list in `.agents/skills/verify-airdesign/features/README.md`                | yes                                                      |
| `taste-catalog`    | the block, measure and part lists and new names in `names.json`                 | yes                                                      |
| `agent-operations` | the operation list and each operation's bullet in the execute guide             | yes                                                      |
| `product-version`  | `packages/catalog/src/product-version.ts`, from the root `package.json` version | yes                                                      |
| `env-example`      | `.env.example`, from the settings in `apps/api/src/platform/settings-table.ts`  | yes                                                      |
| `site-docs`        | the MCP tools, API routes and self-host settings pages in `apps/site/src/docs`  | yes                                                      |
| `lockfile`         | `pnpm-lock.yaml`                                                                | yes                                                      |
| `changelog`        | `CHANGELOG.md`, checked here and written by `pnpm release patch` or `minor`     | a decision: a release                                    |
| `timing-records`   | the three timing records                                                        | a decision: they change alone, in their own pull request |

The feature list is derived from the pages beside it: one line per page, its `# title` and the journeys its text names. Each page but the first declares where it comes in with an `After: <page>` line under its title, the page name without `.md`, so the list keeps the order a person meets the features. To add a feature, add the page with its `After:` line and run `pnpm regen`. A deleted index is rebuilt from its last committed copy.

The taste catalog is derived from the block and part files. A block is a folder in `packages/taste/src/blocks/`, one level under its need, such as `packages/taste/src/blocks/state/statement/`. Its block file is either code or data. Code, such as `packages/taste/src/blocks/plan/agenda/block.ts`, exports the folder name in camelCase and writes its `name:` line. Data, such as `packages/taste/src/blocks/state/statement/block.json`, is a definition in the schema of Doom's instances pack with `"kind": "block"`, drawn through `packages/taste/src/families/kit/data-block.ts`. A folder holds one of the two. The folder names the need, and a `need` written in either is refused. The block's private helpers and tests sit beside its block file, and its measures and fixtures (its sample, variant samples, planned parts, plan deviations and hand-edit items) in its testing folder, as in `packages/taste/src/blocks/state/statement/testing/measure.ts` and `packages/taste/src/blocks/state/statement/testing/fixture.ts`; the row lists them by need. A part is a file in `packages/taste/src/parts/` that exports its file name through `definePart`. It also adds each new block name to `packages/taste/files/blocks/names.json`, mapped to itself; it never changes or removes a line there, so a rename or a retirement stays a hand edit. To add either, add the file and run `pnpm regen`.

The agent operations are derived from the files in `packages/agent/src/operations/`. An operation is a file there that exports its name in camelCase through `defineOperation` and writes its `name:` line, such as `packages/agent/src/operations/icons.ts`. The list is `packages/agent/src/operations/list.ts`. A Markdown file beside it with the same name, such as `packages/agent/src/operations/remove.md`, is its one bullet in the `## Operations` list of `packages/taste/files/procedures/execute/SKILL.md`: the bullet that starts with its call is replaced in place, or the bullet is added at the end of the list. To add an operation, add the file, and its bullet if the guide has none, and run `pnpm regen`.

## What it leaves

Verdict stamps under `packages/taste/files/verdicts` need a judge. `metrics.json` numbers and the other ceilings (`verdict-ceiling.json`, `tooling/boundaries/doom-never-knows.json`, `tooling/source-checks/screen-pages-known.json`) are held by their own checks, which refuse a rise. The font, icon and logo sets are rebuilt from the network by their own scripts.

## Add a generator

Add an entry to `generators.mjs`: `stale(ctx)` returns the stale files exactly (`[]` when fresh), and a safe generator also gives `fix(ctx)`. Return `decision` on an item that must never be run silently. List in `whole` each file whose every line comes from its inputs, so that when `stale` returns nothing, `fix` would leave the file as it is: `pnpm prove --set MOVE` passes such a file outside the named packs while `regen --check` is clean. A file regen writes only in part, or checks loosely like the lockfile, stays out.
