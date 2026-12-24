---
name: final-check
{{deck}}
description: "Run after the last change to a deck, before airdesign_stop_run."
{{page}}
description: "Run after the last change to a page, before airdesign_stop_run."
{{end}}
---

# Final check

1. Read `findings()`. It names the deck's worst ten faults, each with its layer and its fix, and counts the rest by code in `more`; `findings({ limit })` lists up to 500. `clean: true` means every physics check ran and found no fault; it says nothing about taste. Its `advisories` never block: judge each on the slide's screenshot and follow one when it improves the slide. Otherwise `note` says what went unchecked: look at that slide's screenshot or say it went unchecked.
{{deck}}
2. Fix each finding that sits inside what the person asked you to change. Then read `findings({ targets })` again on what you made, the slides you built or the layers you changed on a slide you edited, until `clean` is true or `note` says what went unchecked: faults past the first ten wait in `more`. A fault outside what you made need not clear: report it in your reply, with its slide, and leave it as it is.
3. On the slides you built or changed, apply `recompute-totals` and `one-figure-one-value`: every figure traces to the source and reads the same everywhere. Report a figure you were not asked to change; do not replace it.
{{page}}
2. Fix each finding that sits inside what the person asked you to change, and read `findings()` again until `clean` is true or `note` says what went unchecked. A fault outside what you made need not clear: report it in your reply and leave it as it is.
3. Read the page once against the material: every figure, date, name, price and link is there, spelled as given, and nothing is invented. Apply `recompute-totals` and `one-figure-one-value`. Report a figure you were not asked to change; do not replace it.
{{end}}
4. Only then finish with `airdesign_stop_run`, if you made changes.
