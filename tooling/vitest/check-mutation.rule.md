# Planted faults on changed code are reported

On a pull request, the `check (source)` job without a shard runs `tooling/vitest/check-mutation.mjs` as its step "Report planted faults on changed code", within 4 minutes; it warns about survivors and blocks nothing in ci. A crash fails the step, which the job reports as `mutation: failure` and `pnpm where --ready` reads as a red `mutation` check; a time limit only warns (`tooling/ci/ci-crashes.test.mjs`).
