# A pull request's title, body and base change through `pnpm land`, never `gh pr edit`, which fails here with the Projects (classic) error

`pnpm land --title` and `--body-file` set them (`tooling/land-pull/pull-edit.mjs`), and `pnpm pr-body` fixes a body later. `tooling/refused-commands/refused-commands.mjs` refuses a `gh pr edit` or `gh api` call that sets a body.
