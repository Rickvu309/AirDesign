---
name: redesign-deck
description: "Read when the person hands you an existing deck to fix, tidy, shorten or make look better."
---

# Redesign a deck

**You own the argument, and every figure stays.**

1. Read the deck with `get()`. Recover its ask and its mode, and list every figure in it so none changes or goes missing by accident.
2. Keep the deck's style unless it is broken. A broken one gets `choose-style`.
3. Run `outline` on what the deck says. A slide stays only if the story breaks without it; merge or cut the rest, and cut material that is merely interesting (`one-slide-one-claim`, `deck-length`).
4. Move the answer to the front (`answer-first`). Rewrite label titles as claims (`action-title`) in `plain-words`. Turn a data dump into groups, each with what to do about it.
5. Rebuild each slide that holds only words, figures and blocks in place with `compose({ slide, ... })`, all in one script ending in `stopRun()`; read `compose` and `exhibits` for its fields. It replaces the slide's layers, so edit a slide with a picture or logo instead. Apply `recompute-totals`.
6. Fix what the answer lists in `refused`, `sparse` and `problems` as `compose` says, then check that every listed figure is still there.
7. Run `final-check`.

**Reply:** what the deck now argues, the slides you cut or merged and why, and any figure you corrected.
