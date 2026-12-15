---
name: new-deck
description: "Read when the person asks for a new deck from a brief, notes, data or a document."
---

# New deck

**You own the story.** The deck exists to make one point land with its reader.

1. For a multi-slide residential interior concept or client deck, follow `interior-concept` instead. Otherwise run `outline`. Apply the deck kind's trigger from `air-mode`, then `answer-first`, `end-on-the-ask` and `deck-length`.
2. Read the titles alone and apply `titles-tell-the-story`. Flag gaps in the material before you build.
3. Run `choose-style`: the deck starts in House, and takes the sender's colours and fonts when they gave them.
4. For each slide, apply `block-first`: find the block in `kit` by its job and evidence, read `kit/<block>`, and place it with `insert({ kind: "block", ... })`.
5. Run `check-slide` on each slide as you build it.
6. Read the deck once more as its reader: the titles alone, then each exhibit against its title. Fix what you find.
7. Run `final-check`.

**Reply:** the deck's one point, one line per slide with its title and block, and any gap in the material.
