# Replay first, pay second: a change to a guide, a finding, a block or a tool answer runs `pnpm trial replay` before any paid `pnpm trial run`

Replay for nothing whenever the question is what the same calls now do: refusals, answer words and tokens, findings and drawings, in minutes with no model and no connection past loopback (`tooling/trial/src/replay-compare.test.ts`, `replay-record.test.ts`, `replay-worker.test.ts`).
Pay for a trial run only when the replay says "cannot be replayed past call N: needs a paid run", or when the question is what a model would now choose, which no replay can answer; a paid pair judge counts a pair only when both display orders agree (`judge.rule.md`).
