# The EDITS set's Guards box fails when a test, storm rule or model replay the diff adds or changes passes on the base's product code

`prove-guards.mjs` calls `guardsOnBase` from `tooling/vitest/guards-on-base.mjs`, CI's own check, in a fresh tree at the head, so the author's checkout is never swapped. It is not run in a checkout without that file. A model's own actions are not judged there; a plant inside the model shows that it bites. `prove-guards.test.mjs` holds it.
