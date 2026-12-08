# Full checks take one slot per 16 cores and 12 GB of memory, a slot past the first only while the load average is below the core count; a file from a failed `unit-tests` step can rerun alone without waiting behind them

`tooling/check/machine-lock.test.mjs` holds the slots, the load gate and the small lane.
