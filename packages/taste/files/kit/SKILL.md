---
name: kit
description: "Ready slide blocks and pieces. Read it before you draw an exhibit from scratch."
---

# Kit

Pieces of slide design drawn from plain layers. Copy one into a slide with `airdesign_execute`, then change its words and layers as your own. The copy has no link back to the kit.

```js
const v = variables({})
const [block] = copy({
  from: "kit/title-block",
  parent: slide,
  box: { x: v["layout.margin.side"], y: v["layout.region.title.y"] },
})
const [title, caption] = get({ target: block }).children
update({ target: title, text: "Two new markets lifted revenue 18% in FY26" })
update({ target: caption, text: "Revenue by region, FY25 and FY26, $M" })
```

- `parent` is the slide or frame the piece lands in.
- `box` places the piece: `x` and `y` from the parent's top left. Add `w` and `h` to give it another size. Left out, it lands at the top left at its own size.
- A piece names only the deck's theme colours and text styles, so it takes the deck's look and follows a later theme change.
- Read the piece's layers with `get({ target })` before you change them.

## Blocks

Place a linked block with `insert({ kind: "block", block, parent, box?, ...props })` in `airdesign_execute`. The result is the root layer id. An exhibit goes at `layout.margin.side` and `layout.region.body.y`. Text properties take markdown, such as `**bold**`. Change its data with `update({ target, props })`. Use `get({ target }).origin` to read its block name and saved properties. You can edit text and colours on its layers. Structural edits inside the block detach it.

{{blocks}}

## Pieces

Sizes are pixels on a 1920 by 1080 slide, in the neutral theme. Each frame grows with its words, so change the words freely and read the box again with `get` before you place what comes below. Paint only the one item the title talks about in `accent1`; to move the accent, give the new item `stroke: "accent1"` and the old one `stroke: "none"`. Panels land with square corners: give them `radius.card`, the corner your style names.

Every slide:

- `kit/title-block` (1680 by 105): an assertion title over a muted caption. Place it at `layout.margin.side` and `layout.region.title.y` on every content slide. `Title` is the claim, one sentence with a verb; `Caption` labels the exhibit: what it measures, the scope, the period and the unit.
- `kit/source-line` (1680 by 31): where the numbers come from, at `layout.margin.side` and `layout.region.source.y`. Every slide with outside or derived numbers has one. Its one layer, `Source line`, reads "Source: " and the document, team or date.
- `kit/section-tracker` (480 by 41): the deck's sections, the current one underlined, on every body slide of a deck with three or more sections. Place its right edge on the body region's right edge at `layout.region.title.y`, and narrow the title block to `layout.region.body.w` less 480 and `space.500`. Change the words of `Section 1`, `Section 2` and `Section 3`; mark the current one with `color: "text", stroke: "text"` and the others with `color: "text2", stroke: "none"`.

Openers:

- `kit/cover` (1440 by 368): the first slide: the deck's answer as its title, who it is for and the date. Place it at `layout.margin.side` and `layout.region.body.y`. Change `Title`, `Audience` and `Date`.

Exhibits:

- `kit/numbered-callout` (720 by 86): a numbered marker beside the one claim it makes about an exhibit. Stack copies `space.500` apart beside or under the exhibit. Every copy arrives with `Marker` reading 1: give each copy its own number, setting the text of `Marker` to 1, 2, 3 in order, and change `Claim` to the finding. To pin a number on the exhibit, copy its `Marker` and move the copy onto the spot with `move({ target, parent: slide, box: { x, y } })`.
- `kit/qa-plan-table` (1680 by 368): the work plan, one question per row with its hypothesis, the analysis that tests it, the source and the owner. Place it at `layout.margin.side` and `layout.region.body.y`. Cells are named by column and row, from `Question 1` and `Hypothesis 1` to `Owner 3`; for two questions remove the row 3 cells and `Rule 2`.

## Charts, tables and diagrams

Bar and column charts are blocks. Give one your `rows`, set `focus` to the row the chart is about, `title` to what the reader should see and `subtitle` to the measure, period and unit. On a slide whose title already states the finding, leave the block `title` empty. The block lays out names, bars, values and the zero line from the deck's variables, and lays out again when it is resized or restyled. A long name widens the name column, so keep names to a few words. A bar chart lands at the left of the body, `layout.region.bar.w` wide, where its bars run about three times the width of the names as in expert exhibits: put the takeaway or a second exhibit beside it. A column chart fills the body. Place a source line below the chart at `layout.region.source.y`.

- Ranked items that are not time: the `bar` block.
- One number over periods: the `column` block, or `charts/line` for many periods or a few series.

Other charts, tables and diagrams have a recipe skill: a script that draws one from your data, with the arithmetic done and every arrow attached to its boxes. Read the recipe, change its first lines to your data and run it in one `airdesign_execute` call.

- Exact numbers across rows and columns: `charts/table`.
- Steps in order: `diagrams/process-flow`.
- A system's parts and how they connect: `diagrams/architecture`.
- A question broken into causes or options, each proven, disproven or open: `diagrams/issue-tree`.
