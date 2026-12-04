# Agent-written files over 5,000 tokens cannot grow; new files stay below it. A token is four bytes

The `file-growth` step blocks on a pull request and on this machine, and only warns after it (`scripts/check-steps.mjs`, `check-steps.test.mjs`).
