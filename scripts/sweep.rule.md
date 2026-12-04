# Finished worktrees and branches are swept safely

`pnpm sweep` lists candidates and `pnpm sweep --apply` removes them. `scripts/worktree-guards.test.mjs` and `scripts/sweep.test.mjs` hold the protections in `scripts/worktrees.mjs`. `scripts/gate.test.mjs` holds that the gate stays quick by not listing shared worktrees.
