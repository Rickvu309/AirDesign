---
name: new-deck
description: "Read when the person asks for a new deck from a brief, notes, data or a document."
---

# New deck

**You own the story and the look.** The deck makes one point land, on slides an expert would send. For a multi-slide residential interior concept or client deck, follow `interior-concept` instead.

1. Write who reads the deck, what they should decide or understand, and whether it is presented live or read alone. Then write one row per slide: an action title that states its claim, the evidence from the material, and what the slide shows. Lead with the answer; a deck that asks for a decision or money ends on the ask.
2. Read the titles alone: they should tell the story in order. Flag gaps in the material before you build, and never invent a figure or a source.
3. Choose the deck's look from `looks({ query })` for this sender and reader, see its pictures and patterns, and set it with `variables({ colors, fonts })`, as `air-mode` says. Slide 1 is a cover with presence; its title is the largest type in the deck.
4. Design each slide from layers for what it has to say, and vary the compositions. Draw an exhibit yourself, or place a `kit` block when its geometry comes from data.
5. After each slide, fix every item in the answer's `problems` and look at its screenshot. Redesign any slide that does not look like expert work.
6. Before `airdesign_stop_run`, read `findings()`. It lists at most ten entries and counts the rest in `more`, so fix what it lists in `findings` and read `findings()` again, until `clean` is true or its `note` says what went unchecked. Weigh its `advisories` and keep a choice that is on purpose.

`outline`, `compose`, `check-slide` and `final-check` hold these steps in more detail.

**Reply:** the deck's one point, one line per slide with its title, and any gap in the material.
