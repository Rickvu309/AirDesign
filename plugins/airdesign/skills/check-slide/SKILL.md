---
name: check-slide
description: "Run while building a slide, and after changing one."
---

# Check a slide

1. In the same script, after placing each block or group of layers, read `findings({ target: slide })` and fix what it names before you place the next. It checks the slide as the script has left it, so it costs no extra call. When `clean` is false with no findings, `note` says what went unchecked: rely on the screenshot, or say so in your reply. To try a block before placing it, `findings({ kind: "block", block, ...props })` draws it apart and names its faults or what it refuses.
2. When the slide is finished, take `screenshot({ target: slide })` when a painter is open, and look at it.
3. Check that the evidence earns the title, that one thing fills the slide and draws the eye, that no white band covers a quarter of it, and that its layout differs from its neighbours'. Rebuild it in another `compose` layout when it fails.
