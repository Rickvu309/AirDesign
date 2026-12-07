# Agent-written files over 5,000 tokens cannot grow; new files stay below it. A token is four bytes

A file `pnpm regen` writes whole, such as `docs/packs.md` or Doom's door, is a generator's output, not an agent's, and the limit leaves it out. A file a generator only edits in part, marked `part: true` in `tooling/regen/generators.mjs` (`packwerk.yml`, the feature index README), is still held. The `file-growth` step blocks on a pull request and on this machine, and only warns after it (`scripts/check-steps.mjs`, `check-steps.test.mjs`).
