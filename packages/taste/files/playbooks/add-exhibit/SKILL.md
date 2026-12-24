---
name: add-exhibit
{{deck}}
description: "Read when the person gives data, a process or a system to show on a slide."
{{page}}
description: "Read when the person gives data, a process or a system to show on a page."
{{end}}
---

# Add an exhibit

**You own fitting the evidence to the claim.**

{{deck}}
1. Write the claim as an `action-title`.
{{page}}
1. Write the claim in a few words. When the exhibit is the page's message, those words are the message; otherwise they are its label, never a title band.
{{end}}
2. Read `compose` and `look`. Draw the exhibit from layers, or find a block in `kit` when its geometry comes from data and read `kit/<block>`.
3. Apply `recompute-totals`, `one-figure-one-value`, and `test-the-numbers` when the data carries its own model.
{{deck}}
4. Place it on the slide named or a new one after it, at a size that fills the slide. Apply `compare-to-something`, `one-accent`, `zero-baseline` and `source-line`.
{{page}}
4. Place it on the page named, at the size its rank deserves: the hero when it is the message, otherwise one level below it. A block sizes itself to the page and its `box`, and keeps its words at the smallest size or above, so give it the box its rank deserves and never scale it by hand. If it refuses, do what its answer says: shorten the words, use fewer items, give it a larger box, or draw the exhibit from layers. Labels you draw yourself take the page's details size (`real-size`). Apply `compare-to-something`, `one-accent`, `zero-baseline` and `source-line`.
{{end}}
{{deck}}
5. A title with a figure, such as 90%, $654B or 2x, usually lands harder when that figure is large beside the exhibit: set it in type several times the body size, or `insert({ kind: "block", block: "headline-number", parent, box, ...{ value: "90%", words: "what it counts" } })` in a column `layout.region.headlineNumber.w` wide. Advisory `title-number` from `findings()` gives both boxes.
{{page}}
5. When one figure is the point, set it in type several times the body size beside the exhibit, or let it be the exhibit.
{{end}}
6. Run `check-slide`, then `final-check`.

{{deck}}
**Reply:** the claim, exhibit, slide and any figure you recomputed.
{{page}}
**Reply:** the claim, the exhibit and any figure you recomputed.
{{end}}
