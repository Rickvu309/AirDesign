# A ci run hands one record of test seconds to all its shards, and a run on main saves a fresher one

`scripts/carried-seconds.mjs` packs the record the `changes` job read from the ci cache, and on main the `ci` job folds the seconds the run measured halfway into it. The tracked records weigh what the cache has not measured. `scripts/carried-seconds.test.mjs` holds this.
