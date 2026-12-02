---
name: kit
description: "Ready slide blocks and a cover template. Read it before you draw an exhibit from scratch."
---

# Kit

## Blocks

Blocks are grouped by what the slide needs. Pick the need below and read its list with `airdesign_read_skill({ name: "kit/<need>" })`, then read one block's properties with `airdesign_read_skill({ name: "kit/<block>" })`. In `airdesign_execute`, place it with `insert({ kind: "block", block, parent, box?, ...props })`. Use the returned layer id in `update({ target, props })` to change its data, or in `get({ target }).origin` to read its saved properties. Text props accept Markdown. Structural edits inside the block detach it.

A legend pairs sample marks with labels when a block needs a separate key. A swatch is the small square of colour that keys a series.

For an exhibit that accepts `source`, set it to the dataset, publication or analysis behind the figures.

{{needs}}

## Slide template

Use `copy({ from: "kit/cover", parent, box? })` to place editable layers. The size is in pixels for the neutral theme on a 1920 by 1080 slide. Read the box again with `get` after changing the words.

- `kit/cover` (1440 by 368). `Title`, `Audience` and `Date` open the deck. Place it at `layout.margin.side` and `layout.region.body.y`.
