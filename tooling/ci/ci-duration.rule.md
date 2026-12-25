# Local check time and CI wall time are told apart

`gate-duration` and `check-duration` are local seconds. `ci-duration` is the wall time of the run that judged the `main` commit, the merge queue's or a push run that did not reuse one, and warns over its limit (`tooling/ci/ci-duration.test.mjs`)
