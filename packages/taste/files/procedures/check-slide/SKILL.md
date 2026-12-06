---
name: check-slide
description: "Run while building a slide, and after changing one."
---

# Check a slide

1. In the same script, after placing each block or group of layers, read `get({ target: slide }).problems` and fix what it reports before you place the next. That `get()` measures the slide as the script has left it, so the check costs no extra call. When it answers `measured: false`, an empty list means the layout went unchecked: rely on the screenshot, or say so in your reply.
2. Read the slide's `look` line in the answer: the eye goes from the title to the focal layer. The focal layer should be the evidence the title names, and the body should be mostly used.
3. When the slide is finished, take `screenshot({ target: slide })` when a painter is open, and look at it.
4. Check that the evidence earns the title and that the slide reads in sequence with its neighbours.
