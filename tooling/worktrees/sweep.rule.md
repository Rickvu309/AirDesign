# Finished worktrees and branches are swept safely

`pnpm sweep` lists candidates and `pnpm sweep --apply` removes them. `tooling/worktrees/worktree-guards.test.mjs` and `tooling/worktrees/sweep.test.mjs` hold the protections in `tooling/worktrees/worktrees.mjs`. `tooling/gate/gate.test.mjs` holds that the gate stays quick by not listing shared worktrees.
