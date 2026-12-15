# Holds: check a rule in any order

Each `specs/<topic>` holds a TLA+ model, and a replay elsewhere in the repo drives its edges through the real code. `tooling/test-selection/spec-replays.mjs` names the topics with no replay and why. A pass covers the model under its bounds and the code the replay drives. It does not cover code outside them. Each spec's `covers.json` names its entry in this folder.

## Find the checks your change touches

`node tooling/specs/spec-sync.mjs --since origin/main` names the specs whose covered code this branch moved. Also look for new code that writes the state a check guards, even in a file `covers.json` does not list: a new Doom op that writes a run, a new writer of a deck's edits, a new path that spends a once.

## Judge a failure

Replay the counterexample against the real code, one step at a time.

- A step the code cannot take means the model is wrong. Fix the model from the code, and say what was wrong.
- If every step can happen, it is a bug. Name the commit that introduced it, tell the steps in the code's own words, and say the harm in one sentence. Do not weaken the property or the model until it passes, and do not fix product code in the same change.

Keep a bug you do not fix as an `it.fails` replay test and the property moved to `<Module>.known.cfg` (`tooling/specs/check-specs-known.rule.md`).

## Change a spec with the code

Change the model or replay from the code. One indivisible step in the code stays one action in the model. Change a property only for a promise that changed on purpose, with evidence, and write the old and new wording in the PR. Keep the bounds unless the change makes them wrong.

After a pass, break the code the way the property guards against, for example remove a refusal or reorder a step, and see the replay or TLC fail. Then drop the break. A check you have never seen fail proves nothing. Sync only a check whose model you confirmed against the code.
