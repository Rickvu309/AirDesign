# `pnpm land` judges a head only by the checks GitHub requires for `main`, so a check that is not required never holds a merge or counts as the pull request's failure

`mutation`, CodeQL and any other check that is not required decide nothing. `tooling/land-follow/land-required-checks.test.mjs` holds this.
