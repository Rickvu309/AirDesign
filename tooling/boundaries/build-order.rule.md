# Builds run serially: concurrent `tsc -b` writes leave shared declarations incomplete

`tooling/boundaries/build-order.test.mjs` fails a `pnpm` command in `package.json` or a workflow that builds two projects with `--filter` and no `--workspace-concurrency=1`.
