# Agent-written files over 5,000 tokens cannot grow; new files stay below it. A token is four bytes

A file git's rename detection pairs with a deleted one is measured against that file, so a move adds nothing and a moved file that grew fails by what it grew. A longer import path is not growth.

A file `pnpm regen` writes whole, such as `docs/packs.md` or Doom's door, is a generator's output, not an agent's, and the limit leaves it out. A file a generator only edits in part, marked `part: true` in `tooling/regen/generators.mjs` (`packwerk.yml`, the feature index README), is still held. The `file-growth` step blocks on a pull request and on this machine, and only warns after it (`tooling/check/check-steps.mjs`, `check-steps.test.mjs`).
