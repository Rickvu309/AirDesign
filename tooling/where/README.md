# where

`pnpm where` tells an agent where its work stands, in one call.

```
pnpm where                 this worktree: branch, main, changes, jobs, its pull request and ci
pnpm where --local         the worktree part only, with no network
pnpm where 2499            another pull request, for a lead checking a worker
pnpm where --wait          block until nothing is in motion, then report
pnpm where --ready [<n>]   wait for every check on the head, then print READY, READY-EXCEPT or NOT READY: the hand-in
pnpm where --json          the same report as JSON
pnpm where errors --since <commit>   what production errors changed at or after a merged commit (errors.rule.md)
```

Through `pnpm` each call takes about 2 s, nearly all of it pnpm starting. The same script run directly skips that: `node tooling/where/where.mjs --local` answers in about 0.4 s, and it takes every argument above.

Read the `next` line and run it. Exit 0 means nothing needs you, 1 means act (red or cancelled ci, conflicts with main, a pull request head that is not your commit, a failed detached job, no branch checked out), 2 means a setup fault (no `gh` login, not a GitHub checkout, a bad argument) or a `--wait` that reached its `--timeout`.

## What it reads

- The worktree: branch, commits ahead of and behind `origin/main` as last fetched, conflicts with it, changed files grouped by pack, uncommitted files, and the `pnpm check`, gate, land or `pnpm detach` job of this worktree that runs or waits in the machine queue.
- GitHub, each read bounded by 20 s: the pull request of the branch, the ci run of its head, and when that run is red, each failed test with its first real error. A merged or closed pull request also shows its last red run.
- For each failure: whether this change reaches it (its imports first, then the change map ci uses) and whether the newest ci run on main fails it too. The next step follows land's rules: a failure outside the change with the head's one fresh run unused sends you to `pnpm land`, which takes that run.

Logs come from the job log route, `gh api repos/<repo>/actions/jobs/<id>/logs`. `gh run view --log-failed` returns nothing on this repository.

## Waiting

`--wait` waits for a local job first, checking each second, then the ci run of the head with a growing pause from 10 s to 60 s. Land follows a pull request until it merges, so a running `pnpm land` is the merge wait. The default `--timeout` is 480 s, the limit an agent's tool call survives; call it again when it exits 2.
