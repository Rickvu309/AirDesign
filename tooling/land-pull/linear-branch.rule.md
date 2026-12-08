# A pull request branch holds no merge commit and no work-in-progress commit, because a rebase merge replays commit by commit

The `linear-branch` step (`tooling/land-pull/linear-branch.mjs`) and the pre-push hook refuse a merge commit since `origin/main` or a `wip`, `fixup!`, `squash!` or `amend!` title, and print `node tooling/land-pull/linear-branch.mjs --rebuild`. `pnpm land` rebuilds such a branch as one commit. `linear-branch.test.mjs` holds it.
