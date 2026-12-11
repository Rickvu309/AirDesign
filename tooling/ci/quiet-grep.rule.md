# A shell script never pipes into a quiet grep

`tooling/ci/quiet-grep.test.mjs` fails a tracked `.sh` file that pipes a command into `grep -q`. A quiet grep leaves at its first match, the command before it is cut off, and under `pipefail` the match counts as a failure, or a fault an `if` was looking for is missed. Read all of the input first, as `found` does in `tests/self-host/walk.sh`, or test the text with `[[ ]]`.
