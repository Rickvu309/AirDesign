---
name: column
description: "Before you draw a column chart to compare periods, read the script for vertical columns."
---

# Column chart

Vertical columns over periods: quarters, months, years. Draw it yourself from rectangles and text; this guide gives the arithmetic.

## When

- One number over 3 to 12 periods, in time order. Above 12 periods, draw a `charts/line`.
- Items that are not time go on a `charts/bar`, ranked. Parts of each period's total go on a `charts/stacked-column`.
- Values of zero or more.

## The rules

- Periods run left to right, oldest first. Never sort them.
- Columns start at one zero line and the tallest column takes the whole height: height = value / largest × plot height.
- Label the data: each value sits just above its column, so there is no value axis and no gridlines.
- Each period's name sits under its column, centred in the column's slot, in up to two lines. Never turn a name on its side: shorten it instead, "Q1 25" rather than "First quarter 2025", or name the year once in the header.
- A column takes `chart.barShare` of its slot, `chart.columnMax` at most, so the gaps stay smaller than the columns.
- One column in `accent1`, the period the title talks about, often the latest, with its value in bold. The others are `text` at 20% opacity. Mark an estimate in its name: "2027E".
- The unit lives once, in the header above the chart: "Revenue, $M". Values are bare numbers at one precision.

## The script

Change the five values at the top: the slide, the header, the periods in order, the period to accent and how a value reads. The rest reads the deck's variables and does the arithmetic. The chart fills the slide's body region; to place it elsewhere, change `box`.

```js
const slide = "<slide id>"
const header = "**Revenue**, $M"
const rows = [
  ["Q1 25", 38],
  ["Q2 25", 41],
  ["Q3 25", 43],
  ["Q4 25", 46],
  ["Q1 26", 48],
  ["Q2 26", 52],
  ["Q3 26", 55],
  ["Q4 26", 59],
]
const accent = "Q4 26"
const shown = (value) => `${value}`

const v = variables({})
const box = {
  x: v["layout.margin.side"],
  y: v["layout.region.body.y"],
  w: v["layout.region.body.w"],
  h: v["layout.region.body.h"],
}
const block = { textWidth: 0.56 }
const body2 = v["text.body2"].fontSize
const lineH = Math.ceil(body2 * v["leading.body2"])
const rule = v["sizing.rule"]
const inset = v["space.050"]
const wide = (words, size) => Math.ceil(words.replaceAll("*", "").length * size * block.textWidth)
const largest = Math.max(...rows.map(([, value]) => value))
const slot = box.w / rows.length
const lines = rows.some(([name]) => wide(name, body2) > slot - 2 * inset) ? 2 : 1
const nameH = lines * lineH
const base = box.h - nameH - v["chart.labelGap"]
const plotTop = v["space.1600"]
const thick = Math.min(v["chart.columnMax"], Math.round(slot * v["chart.barShare"]))
const muted = { fill: "text", opacity: v["opacity.200"] }

const chart = insert({ parent: slide, kind: "frame", layout: "none", name: "Column chart", box })
insert({
  parent: chart,
  kind: "text",
  name: "Header",
  textStyle: "body2",
  text: header,
  box: { x: 0, y: 0, w: box.w, h: lineH },
})
rows.forEach(([name, value], i) => {
  const x = Math.round(i * slot)
  const w = Math.round((i + 1) * slot) - x
  const h = Math.max(rule, Math.round(((base - plotTop) * value) / largest))
  const lit = name === accent
  insert({
    parent: chart,
    kind: "shape",
    shape: "rect",
    name: "Column",
    radius: 0,
    ...(lit ? { fill: "accent1" } : muted),
    box: { x: x + Math.round((w - thick) / 2), y: base - h, w: thick, h },
  })
  insert({
    parent: chart,
    kind: "text",
    name: "Value",
    padding: 0,
    textStyle: "body2",
    text: lit ? `**${shown(value)}**` : shown(value),
    align: "center",
    box: { x, y: base - h - v["gap.related"] - lineH, w, h: lineH },
  })
  insert({
    parent: chart,
    kind: "text",
    name: "Name",
    padding: { t: 0, r: inset, b: 0, l: inset },
    textStyle: "body2",
    color: "text2",
    text: name,
    align: "center",
    alignV: "top",
    box: { x, y: base + v["chart.labelGap"], w, h: nameH },
  })
})
insert({
  parent: chart,
  kind: "shape",
  shape: "rect",
  name: "Zero line",
  radius: 0,
  fill: "text",
  opacity: v["chart.axisOpacity"],
  box: { x: 0, y: base, w: box.w, h: rule },
})
get({ target: chart }).problems
```

## After the script

- `problems` is empty, or a period's name needs fewer words.
- Read the title again: the accented column is the period it talks about.
- A source line sits below the chart, at `layout.region.source.y`.
