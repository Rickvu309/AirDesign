# A pull request's ci failure that is main's own failure never counts against it, and land never tells its agent to fix main's error

`tooling/fresh-run/main-red.mjs`, held by `main-red.test.mjs` and `land-main-red.test.mjs`. A failure that adds any test of its own stays the PR's.
