# Stopping a verify run touches only runs of this worktree, found by an `owner` file each run gets before any process starts

`leftover-runs.test.mjs` lists a worktree's runs and names the owner of another's. `verify-airdesign stop` refuses a run another worktree started. `launch-cleanup.test.mjs` and `proof.test.mjs` hold that a run cleans up after itself on failure or signal.
