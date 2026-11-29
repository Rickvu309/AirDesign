---
name: kit
description: "Ready slide blocks and pieces. Read it before you draw an exhibit from scratch."
---

# Kit

## Blocks

Find a block below and read its properties with `airdesign_read_skill({ name: "kit/<block>" })`. In `airdesign_execute`, place it with `insert({ kind: "block", block, parent, box?, ...props })`. Use the returned layer id in `update({ target, props })` to change its data, or in `get({ target }).origin` to read its saved properties. Text props accept Markdown. Structural edits inside the block detach it.

{{blocks}}

## Pieces

Use `copy({ from: "kit/<piece>", parent, box? })` to place editable layers. Sizes below are in pixels for the neutral theme on a 1920 by 1080 slide. Read the box again with `get` after changing the words.

- `kit/title-block` (1680 by 105). `Title` states the claim and `Caption` labels the exhibit. Place it at `layout.margin.side` and `layout.region.title.y`.
- `kit/source-line` (1680 by 31). `Source line` credits outside or derived numbers. Place it at `layout.margin.side` and `layout.region.source.y`.
- `kit/section-tracker` (480 by 41). Underline the current section among `Section 1`, `Section 2` and `Section 3`. Align its right edge with the body region.
- `kit/cover` (1440 by 368). `Title`, `Audience` and `Date` open the deck. Place it at `layout.margin.side` and `layout.region.body.y`.
- `kit/numbered-callout` (720 by 86). Numbered marker beside a finding. Update `Marker` and `Claim`.
- `kit/qa-plan-table` (1680 by 368). Work plan with a question, hypothesis, analysis, source and owner per row. Name cells like `Question 1`.

## Recipes

Read `charts/line` for several periods or series, `charts/table` for exact values, and `diagrams/architecture` for connected systems.
