# A run a short rate limit killed is set aside and rerun, a usage limit stops the trial at once, arms alternate, and a resumed trial never counts a run twice

Before any setup, each arm's agent answers one request in its own environment, or the trial stops with a plain message and sets nothing up. `tooling/trial/src/trial.test.ts` and `tooling/trial/src/tally.test.ts` hold it; `tooling/trial/src/transcript.test.ts` holds which results are void and which are a usage limit.
