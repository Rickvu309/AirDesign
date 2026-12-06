---
name: choose-style
description: "Run when choosing a deck's look."
---

# Choose a style

1. A template the person names keeps its own theme and size; use `from-template`. A deck being redesigned keeps its style when it fits.
2. Otherwise choose for the audience: `consulting` for executive decisions and reviews, `technical` for engineering, `clinical` for health and care, `neutral` for team readouts, `midnight` or `editorial` for a live pitch.
3. Read `airdesign_get_style({ name })` for the style's look and its variants.
4. Apply it with `variables({ style, variant })` in `execute`. A client's colour comes from its logo with `colors: { accent1: "brand:<domain>" }`.
