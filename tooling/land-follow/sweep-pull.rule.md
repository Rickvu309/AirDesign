# Land removes a merged pull request's own worktrees and branch

It removes only what the merged head contains and leaves anything in use or unsaved. The directory land runs in stays, because deleting it makes `process.cwd()` throw; `pnpm sweep` removes it later. `tooling/worktrees/sweep.test.mjs`, `tooling/land-follow/sweep-pull.test.mjs` and `tooling/land/land.test.mjs` hold this.
