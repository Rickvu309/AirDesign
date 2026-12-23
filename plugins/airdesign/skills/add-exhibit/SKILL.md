---
name: add-exhibit
description: "Read when the person gives data, a process or a system to show on a slide."
---

# Add an exhibit

**You own fitting the evidence to the claim.**

1. Write the claim as an `action-title`.
2. To explain a process, a system or an experience, follow `diagram`. Otherwise read `compose` and `look`, then draw the exhibit from layers, or find a block in `kit` when its geometry comes from data and read `kit/<block>`.
3. Apply `recompute-totals`, `one-figure-one-value`, and `test-the-numbers` when the data carries its own model.
4. Place it on the slide named or a new one after it, at a size that fills the slide. Apply `compare-to-something`, `one-accent`, `zero-baseline` and `source-line`.
5. A title with a figure, such as 90%, $654B or 2x, usually lands harder when that figure is large beside the exhibit: set it in type several times the body size, or `insert({ kind: "block", block: "headline-number", parent, box, ...{ value: "90%", words: "what it counts" } })` in a column `layout.region.headlineNumber.w` wide. Advisory `title-number` from `findings()` gives both boxes.
6. Run `check-slide`, then `final-check`.

**Reply:** the claim, exhibit, slide and any figure you recomputed.
