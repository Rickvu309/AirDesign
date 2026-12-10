---
name: final-check
description: "Run after the last change to a deck, before airdesign_stop_run."
---

# Final check

1. Read `findings()`. It names the deck's worst ten faults, each with its layer and its fix, and counts the rest by code in `more`. `clean: true` means every check ran and found nothing. Otherwise `note` says what went unchecked: look at that slide's screenshot or say it went unchecked.
2. Fix each finding that sits inside what the person asked you to change, then read `findings({ target: slide })` again. Report every other finding in your reply, with its slide, and leave it as it is.
3. On the slides you built or changed, apply `recompute-totals` and `one-figure-one-value`: every figure traces to the source and reads the same everywhere. Report a figure you were not asked to change; do not replace it.
4. Only then finish with `airdesign_stop_run`, if you made changes.
