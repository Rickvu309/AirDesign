# A trial copies the person's login only into a run's private home, removes it on every way out, and writes back only a genuine refresh

`tooling/trial/src/runner.test.ts` and `tooling/trial/src/scratch.test.ts` hold it. `tooling/trial/src/test-home.ts` gives each test file a fake home, and `tooling/trial/src/fixture.ts` refuses to run under the real one.
