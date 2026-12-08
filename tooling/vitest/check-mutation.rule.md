# Planted faults on changed code are reported

The `mutation` job runs `tooling/vitest/check-mutation.mjs`; it warns about survivors and blocks nothing. A crash fails the job and a time limit only warns (`tooling/ci/ci-crashes.test.mjs`).
