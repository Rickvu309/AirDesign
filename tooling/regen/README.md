# regen

One command rebuilds every derived file a change made stale. Run it before `pnpm land`.

```sh
pnpm regen                 # run each safe generator whose inputs changed since origin/main
pnpm regen --check         # write nothing, list every stale derived file, exit 1 if any
pnpm regen --all           # run every safe generator
pnpm regen --only <name>   # run one
pnpm regen --dry-run       # what a plain run would fix, writing nothing
pnpm regen --base <ref>    # compare with another ref than origin/main
pnpm regen --json          # the same answer as one JSON line
```

Exit 0: nothing is left to do. Exit 1: something is stale, failed or waits on a decision; each line names the file, why, and the command. Exit 2: a usage or setup mistake, with one line.

A plain run twice changes nothing the second time. `--check` reads every generator whatever changed, so a file that was already stale on `origin/main` shows there and not in a plain run.

## What it covers

Each generator lives in `generators.mjs` with its `writes`, `inputs`, `command`, `safe`, the `check` step it pairs with in `scripts/check-steps.mjs`, and `needs` (generators that run first).

| Generator        | Writes                                                           | Safe                                                     |
| ---------------- | ---------------------------------------------------------------- | -------------------------------------------------------- |
| `packs-page`     | `docs/packs.md`                                                  | yes                                                      |
| `todo-ceiling`   | `todo_ceiling` in `packwerk.yml`                                 | yes to lower it, a decision to raise it                  |
| `feature-index`  | the list in `.agents/skills/verify-airdesign/features/README.md` | yes                                                      |
| `lockfile`       | `pnpm-lock.yaml`                                                 | yes                                                      |
| `timing-records` | the three timing records                                         | a decision: they change alone, in their own pull request |

The feature list is derived from the pages beside it: one line per page, its `# title` and the journeys its text names, sorted by title. To add a feature, add the page and run `pnpm regen`.

## What it leaves

Verdict stamps under `packages/taste/files/verdicts` need a judge. `metrics.json` numbers and the other ceilings (`verdict-ceiling.json`, `scripts/doom-never-knows.json`, `scripts/screen-pages-known.json`) are held by their own checks, which refuse a rise. The font, icon and logo sets are rebuilt from the network by their own scripts.

## Add a generator

Add an entry to `generators.mjs`: `stale(ctx)` returns the stale files exactly (`[]` when fresh), and a safe generator also gives `fix(ctx)`. Return `decision` on an item that must never be run silently.
