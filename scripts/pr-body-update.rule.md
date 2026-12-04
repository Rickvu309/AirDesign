# A PR body is set only through `pnpm land --body-file` or `pnpm pr-body`, which run the body rules of `bar` first, never through a raw `gh api` PATCH

`scripts/pr-body-update.mjs` writes nothing when a body rule fails or the head or base moved. A push between its last read and the PATCH is the one window left; the next `bar` run judges that body. `scripts/pr-body-update.test.mjs`, `scripts/land-bar-body.test.mjs` and `scripts/bar-base.test.mjs` hold it.
