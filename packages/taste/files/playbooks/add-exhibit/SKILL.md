---
name: add-exhibit
description: "Read when the person gives data, a process or a system to show on a slide."
---

# Add an exhibit

**You own fitting the evidence to the claim.**

1. Write the claim as an `action-title`.
2. Read `compose` and choose the layout: the full exhibit, the exhibit and takeaway, or numbers over an exhibit. Find the block in `kit` and read `kit/<block>`.
3. Apply `recompute-totals`, `one-figure-one-value`, and `test-the-numbers` when the data carries its own model.
4. Place it on the slide named or a new one after it, in the layout's box. Apply `compare-to-something`, `one-accent`, `zero-baseline` and `source-line`.
5. A title with a figure, such as 90%, $654B or 2x, is not done until that figure is large beside the exhibit: use the exhibit and takeaway layout, or `insert({ kind: "block", block: "headline-number", parent, box, ...{ value: "90%", words: "what it counts" } })` in a column `layout.region.headlineNumber.w` wide. Problem `title-number` gives both boxes.
6. Run `check-slide`, then `final-check`.

**Reply:** the claim, block, layout, slide and any figure you recomputed.
