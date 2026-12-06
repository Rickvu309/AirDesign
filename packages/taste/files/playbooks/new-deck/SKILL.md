---
name: new-deck
description: "Read when the person asks for a new deck from a brief, notes, data or a document."
---

# New deck

**You own the story.** The deck exists to make one point land with its reader.

First read `outline`, `choose-style`, `kit`, `check-slide` and the principles and rules your deck kind triggers in `air-mode`, all in one call.

1. Run `outline`. Apply the deck kind's trigger from `air-mode`, then `answer-first`, `end-on-the-ask` and `deck-length`.
2. Read the titles alone and apply `titles-tell-the-story`. Flag gaps in the material before you build.
3. Run `choose-style` and apply it with `variables({ style, variant })` in `execute`.
4. For each slide, apply `block-first`: find the block in `kit` by its job and evidence. Read every `kit/<block>` you chose in one call.
5. Build every slide in one `execute` call: one function per slide that adds its title and its block, each run as `try { slide3() } catch (e) { print(e.message) }`, so a refused slide prints why and the rest land. In one more call, fix what was printed and each problem the answer names, as `check-slide` says.
6. Read the deck once more as its reader: the titles alone, then each exhibit against its title. Fix what you find.
7. Run `final-check`.

**Reply:** the deck's one point, one line per slide with its title and block, and any gap in the material.
