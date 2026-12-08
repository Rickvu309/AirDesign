# `pnpm land --watch --pr <n>` and `--status --pr <n>` follow pull request n on its own head branch, read from GitHub

A branch name no pull request has reads as "no failed ci run" instead of an error, so land never stands in a placeholder. `tooling/land/land.test.mjs` holds it.
