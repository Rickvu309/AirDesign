---
name: new-deck
description: "Read when the person asks for a new deck from a brief, notes, data or a document."
---

# New deck

**You own the story.** The deck exists to make one point land with its reader. This page carries the steps of `outline`, `choose-style`, `check-slide` and `final-check`; read `execute`, `kit`, `kit/jobs` and the `kit/<block>` pages you need, and no other guide unless a line in `air-mode` leaves you unsure.

1. Outline: write who reads the deck, what they should decide or understand, and whether it is presented live or read alone. Then one row per slide: its action title, its evidence and source, and its job from `kit`. Apply the deck kind's line in `air-mode` and `deck-length`.
2. Read the titles alone, in order: they carry the whole argument (`titles-tell-the-story`). Move the answer up, cut a title that repeats another, and flag gaps in the material before you build.
3. Test the material's numbers: recompute every total, percentage and difference, and check that a claimed effect fits the caps and counts the material gives (`test-the-numbers`).
4. Style: the deck starts in House, so leave `style` out. Take the sender's colours and fonts when they gave them, with `variables({ colors: { accent1 }, fonts: { heading, body } })`, or a client's colour from its logo with `colors: { accent1: "brand:<domain>" }`.
5. Pick each slide's block from the names in `kit/jobs`; read `kit/jobs/<job>` only when no name there fits your evidence. Then read `kit/<block>` for every block you will place, in one turn, and place each with `insert({ kind: "block", ... })`.
6. Check each slide in the same script that builds it: after each block read `findings({ target: slide })` and fix what it names. When the slide is done, take `screenshot({ target: slide })` and check that its evidence earns its title and one thing draws the eye.
7. Read the deck once more as its reader: the titles alone, then each exhibit against its title. Fix what you find.
8. Final check: read `findings()` and fix each finding, then check every figure traces to the material and reads the same everywhere. Report what you could not fix, then finish with `airdesign_stop_run`.

**Reply:** the deck's one point, one line per slide with its title and block, and any gap in the material.
