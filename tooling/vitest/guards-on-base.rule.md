# A test a change adds or edits must fail without that change

The `mutation` job runs `tooling/vitest/guards-on-base.mjs --base HEAD^1` on every pull request. It puts back the merge base's product code in place, keeps the pull request's tests, storm and models, and runs:

- each test file the pull request adds: at least one of its tests must fail there, or the file must fail to load;
- each test file it edits, judged by the tests whose lines it adds;
- the replays of each model whose `.tla` or `.cfg` it changes;
- `pnpm storm` when it changes storm's rules, traces or seeds: some seed or saved trace must break there.

Tests count only when the pull request also changes product code. A file that passes there is named with `PASSES ON BASE`, and the job goes red. The way out is one line in a commit message, `Not a guard: <file or folder>: <why>`, for a refactor's tests or a test of behaviour that already held. The job prints every excuse it used. A run past its time limit, or a browser or journey spec, is printed as not judged and blames nobody. A model's own actions are not judged here: the model reads no product code, so only a plant inside the model shows that it bites. `tooling/vitest/guards-on-base.test.mjs` holds it on a scratch repository. `pnpm check:guards` runs it locally against `origin/main` on a clean worktree.
