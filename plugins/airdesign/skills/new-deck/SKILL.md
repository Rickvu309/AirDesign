---
name: new-deck
description: "Read when the person asks for a new deck from a brief, notes, data or a document."
---

# New deck

**You own the story and the look.** The deck makes one point land, on slides an expert would send.

1. For a multi-slide residential interior concept or client deck, follow `interior-concept` instead. Otherwise run `outline`, applying `answer-first`, `end-on-the-ask` and `deck-length`, and give each row its layout from `compose`.
2. Read the titles alone and apply `titles-tell-the-story`. Flag gaps in the material before you build.
3. Run `choose-style`: the deck starts in House, and takes the sender's colours and fonts when they gave them.
4. Read `compose` and paste its boxes into every script. Slide 1 is the cover, layout 1. A deck that asks for a decision or money ends on the closing ask, layout 7. No two slides in a row share a layout.
5. Build each slide in its layout. Find each exhibit's block in `kit` by its job and evidence, read `kit/<block>`, and place it in the layout's box with `insert({ kind: "block", ... })`.
6. Run `check-slide` on each slide as you build it, and look at its screenshot.
7. Look at the screenshots side by side as the reader. Rebuild any slide with white space over a quarter of it, words smaller than `body`, or the same shape as its neighbour.
8. Run `final-check`.

**Reply:** the deck's one point, one line per slide with its title and layout, and any gap in the material.
