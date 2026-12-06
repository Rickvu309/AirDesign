---
name: final-check
description: "Run after the last change to a deck, before airdesign_stop_run."
---

# Final check

1. List the slides with `get().slides`, then read `get({ target: slide }).problems` for each one. Any read lists at most ten problems: when a slide returns ten, fix what is yours and read it again, or say its check is incomplete. When a read answers `measured: false`, look at the slide's screenshot or say it went unchecked.
2. Fix each problem that sits inside what the person asked you to change, then read that slide again. Report every other problem in your reply, with its slide, and leave it as it is.
3. On the slides you built or changed, apply `recompute-totals` and `one-figure-one-value`: every figure traces to the source and reads the same everywhere. Report a figure you were not asked to change; do not replace it.
4. Only then finish with `airdesign_stop_run`, if you made changes.
