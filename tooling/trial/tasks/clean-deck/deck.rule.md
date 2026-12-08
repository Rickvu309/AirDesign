# A clean-deck run passes only when the one deck read back over MCP has three slides and every slide reads measured with no problem

`tooling/trial/tasks/clean-deck/deck.test.ts` holds it. The checks read each slide's problems with `get`, which both arms answer in the same words as `findings`, so the judge is the same on main and on the change. The task reuses the three-slide stack, so `tooling/trial/tasks/three-slides/stack.test.ts` holds that no session cookie outlives the run.
