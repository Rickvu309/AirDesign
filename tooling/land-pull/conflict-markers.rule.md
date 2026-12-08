# A conflict with `main` is found before the push

`pnpm land` runs `git merge-tree` before the push. The `conflict-markers` step warns about a committed marker and blocks nothing.
