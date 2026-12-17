---
name: compose
description: "Run before placing anything on a slide: the layouts a slide takes, the boxes that fill it, and what never stands alone."
---

# Compose a slide

A slide looks expert when one thing fills it, at a size the back row reads. It looks generic when a small block floats in white space, when every slide has the same shape, and when the cover is one line of text.

## The boxes

Paste this at the top of every script that places layers. Every box below comes from it.

```js
const v = variables({});
const L = v["layout.margin.side"], W = v["layout.region.body.w"], TY = v["layout.region.title.y"];
const BY = v["layout.region.body.y"], BH = v["layout.region.body.h"], G = v["gap.section"];
const body = { x: L, y: BY, w: W, h: BH };
const wide = { x: L, y: BY, w: Math.round(W * 0.64), h: BH };
const side = { x: L + Math.round(W * 0.64) + G, y: BY, w: W - Math.round(W * 0.64) - G, h: BH };
const band = { x: L, y: BY - v["space.500"], w: W, h: v["space.2000"] + v["space.500"] };
const underY = band.y + band.h + v["space.250"];
const under = { x: L, y: underY, w: W, h: BY + BH - underY };
const titleH = Math.ceil(v["text.title"].fontSize * v["text.title"].lineHeight);
const title = (s, text, color) => insert({ parent: s, kind: "text", textStyle: "title", text, box: { x: L, y: TY, w: W, h: titleH }, ...(color ? { color } : {}) });
```

## The layouts

Pick one per slide from what its evidence is. Two slides in a row never share a layout, and a deck of five or more uses at least four.

1. **Cover.** `insert({ kind: "slide", fill: "accent2" })`. A `caption` line with the sender and the occasion at `TY`, the deck's one point in `display` from `BY + 240`, at most `W * 0.85` wide and three lines, then the audience and date in `body` under it. Every word in colour `background`. Nothing else: no picture, no shape, no block.
2. **Full exhibit.** A chart, table, diagram or flow block in `body`. Use it when the evidence has six or more values, steps or parts.
3. **Exhibit and takeaway.** The exhibit block in `wide`. In `side`, a `rect` with fill `background2`, then inside it, inset by `G`, the figure that proves the title in `bigNumber` and colour `accent1`, and under it two short paragraphs in `body` that say what the figure means and what to do about it.
4. **Numbers over an exhibit.** A `stat-strip` of three or four figures in `band`, and the chart or table that explains them in `under`.
5. **Statement.** One quote or claim in `display`, at most `W * 0.85` wide, from `BY + 60`. A quote gets curly quotation marks, and the person, role and company in `body` and colour `text2` under it. Use it only for a customer's own words, or to open a section in a deck of eight slides or more. A slide that gives the answer is layout 3 or 6, never a statement.
6. **Columns.** Two to four options, phases or groups side by side, each `(W - G * (n - 1)) / n` wide and `BH` tall. Each column opens with its name in `heading`, then a figure in `bigNumber` when it has one, then at most three points in `body`. The recommended column sits on a `rect` with fill `background2`, and its name takes colour `accent1`. Each column holds a figure or two to three points; two figures with nothing more are layout 4 or 3.
7. **Closing ask.** `insert({ kind: "slide", fill: "accent2" })`. The ask as the title in colour `background`, then one column per decision, as in layout 6: its figure in `bigNumber` and what it buys in `body`, all in colour `background`, with no `rect`.

## What never stands alone

These blocks keep their own height and leave the slide half empty when placed alone in `body`: `stat-strip`, `kpi`, `headline-number`, `recommendation`, `callout-box`, `customer-quote`, `next-steps` and a list of points. Use them inside a layout above: a `stat-strip` in layout 4, a recommendation as layout 3's panel or layout 6's columns, a quote as layout 5, next steps as layout 6 or a `process` block in `body`.

## Size and colour

- Words on a slide are `body` or larger. `body2` is for table cells, `caption` for the source line only.
- Every exhibit box ends at the body's bottom edge, `BY + BH`. After placing it, `findings({ target: slide })` naming `empty-band` means the slide is unfinished.
- Give a block every text prop it takes, such as `title`, `subtitle` and `source`, even as `""`: a prop left out shows sample words.
- One `accent1` mark per light slide: the bar, figure or column the title names. Everything else is ink and grey.
