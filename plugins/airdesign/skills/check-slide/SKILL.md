---
name: check-slide
description: "Run while building a slide, and after changing one."
---

# Check a slide

1. Fix every item in the answer's `problems` before you place the next block. In the same script, `findings({ target: slide })` checks the slide as the script has left it at no extra call: fix what it lists in `findings`. `clean` covers physical faults only; its `advisories` never block, so judge them on the screenshot in step 2. When `clean` is false with no findings, `note` says what went unchecked: rely on the screenshot, or say so in your reply. To try a block before placing it, `findings({ kind: "block", block, ...props })` draws it apart and names its faults or what it refuses.
2. When the slide is finished, take `screenshot({ target: slide })` when a painter is open, and look at it, advisories included.
3. Check that the evidence earns the title, then judge the picture against `compose`'s list. Redesign the slide when it fails.
