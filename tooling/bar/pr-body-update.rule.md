# A PR body is set only through `pnpm land --body-file` or `pnpm pr-body`, which run the body rules of `bar` first, never through a raw `gh api` PATCH

`tooling/bar/pr-body-update.mjs` writes nothing when a body rule fails or the head or base moved. A push between its last read and the PATCH is the one window left; the next `bar` run judges that body. `tooling/bar/pr-body-update.test.mjs`, `tooling/land/land-bar-body.test.mjs` and `tooling/bar/bar-base.test.mjs` hold it.
