# A before/after needs no commit: the base carries the head's look states, journeys and Aira streams

`.agents/skills/verify-airdesign/bin/proof.test.mjs` reaches a head-only state, through a head-only journey step, on the carried base, and still calls it new when the base cannot reach it.
