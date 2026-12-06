---
name: restyle
description: "Read when the person asks to change a deck's brand, colours, fonts or style."
---

# Restyle

**You own the look, never the words or figures.**

1. Run `choose-style` for the audience, or take the brand the person names: `colors: { accent1: "brand:<domain>" }` takes a client's colour from its logo.
2. Apply it with `variables({ style, variant })` in `execute`, so every slide follows. Set a raw value on a layer only where the person asks for that layer.
3. Run `check-slide` on every slide, and fix what the new look breaks: `contrast`, `readable-size` and `fits-its-box` above all.
4. Leave every word, figure and the slide order as they were (`keep-the-persons-work`).
5. Run `final-check`.

**Reply:** the style and variant, what changed across the deck, and each slide you had to fix.
