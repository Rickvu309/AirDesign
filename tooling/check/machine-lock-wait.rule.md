# The check lane's wait is said

`takeMachineLock` in `tooling/check/machine-lock.mjs` prints the place in line and the expected wait. `tooling/check/machine-lock.test.mjs` fails a wait that skips the checks ahead, a promised wait from an empty log, and a run the log left out.
