import { BlockPropertyError, blockRules, choice, filled, names, text, keysOf } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { niceTicks } from "../nice-ticks.js"
import { acrossLabels, chartHeader, subtitleMeaning, titleMeaning, valueLabels } from "./chart.js"
import { plotted, type Plotted } from "../plotted-property.js"
import { defineBlock } from "./define-block.js"

const rules = blockRules({ least: 8, most: 500, named: 12, half: 0.5, near: 0.2 })
const none = { t: 0, r: 0, b: 0, l: 0 } as const

type Known = { readonly name: string; readonly x: number; readonly y: number; readonly key: string }

const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

function averageLines(known: readonly Known[], kit: Kit): readonly Child[] {
  const x = mean(known.map((each) => each.x))
  const y = mean(known.map((each) => each.y))
  return [
    kit.part("reference-line", { name: "Average across", orientation: "vertical", emphasis: "muted" }, { plot: { x } }),
    kit.part("reference-line", { name: "Average up", orientation: "horizontal", emphasis: "muted" }, { plot: { y } }),
    kit.part(
      "threshold-label",
      { name: "Average across label", text: "Average", side: "above" },
      { plot: { x, y: "start" } },
    ),
    kit.part(
      "threshold-label",
      { name: "Average up label", text: "Average", side: "right" },
      { plot: { x: "end", y } },
    ),
  ]
}

function sideFor(
  item: Known,
  known: readonly Known[],
  span: { readonly x: number; readonly y: number },
  middle: number,
) {
  const around = known
    .filter((other) => other !== item)
    .map((other) => ({ dx: (other.x - item.x) / span.x, dy: (other.y - item.y) / span.y }))
    .filter(({ dx, dy }) => Math.hypot(dx, dy) < rules.near)
  const crowd = { right: around.filter(({ dx }) => dx >= 0).length, left: around.filter(({ dx }) => dx < 0).length }
  const preferred = item.x <= middle ? "right" : "left"
  const other = preferred === "right" ? "left" : "right"
  return crowd[preferred] > crowd[other] ? other : preferred
}

export const scatter = defineBlock({
  name: "scatter",
  need: "prove",
  purpose: "Show whether two measures move together, one point per item.",
  guidance:
    "Give eight items or more, each with two measures. Name in named only the items the message is about. Claim that the measures move together, not that one causes the other. A third measure goes to the bubble block.",
  layout: "plot",
  minimum: blockRules({ w: 640, h: 520 }),
  props: {
    title: text("Smaller stores sell more per square metre, except Bath", titleMeaning),
    subtitle: text("Sales per square metre against store size, 18 UK stores, FY25", subtitleMeaning),
    across: filled("Store size, thousand m²", "the measure across, with its unit"),
    up: filled("Sales per m², £ thousand", "the measure up, with its unit"),
    items: plotted(
      [
        ["Leeds", 1.4, 13.6],
        ["York", 2.3, 11.9],
        ["Bath", 2.0, 5.2],
        ["Exeter", 2.2, 11.4],
        ["Derby", 2.6, 10.8],
        ["Hull", 2.9, 10.1],
        ["Leicester", 3.1, 9.6],
        ["Cardiff", 3.3, 10.4],
        ["Norwich", 3.6, 9.1],
        ["Bristol", 3.9, 8.8],
        ["Nottingham", 4.1, 8.2],
        ["Sheffield", 4.4, 8.6],
        ["Newcastle", 4.6, 7.6],
        ["Liverpool", 4.9, 7.9],
        ["Edinburgh", 5.1, 7.1],
        ["Manchester", 5.5, 6.8],
        ["Birmingham", 5.8, 6.2],
        ["Glasgow", 6.3, 6.0],
      ],
      { min: rules.least, max: rules.most },
    ),
    named: names(
      ["Leeds", "Bath"],
      { min: 0, max: rules.named },
      "names of the items the message is about, drawn in colour and named beside their points",
    ),
    averages: choice(["both", "none"], "both"),
    note: text(
      "",
      'text under the chart naming items left off for a missing measure, such as "2 stores without data"; needed when a value is null',
    ),
  },
  variants: [],
  build: ({ title, subtitle, across, up, items, named, averages, note }, kit) => {
    const unknown = named.find((name) => !items.some(([each]) => each === name))
    if (unknown !== undefined)
      throw new BlockPropertyError("named", `scatter: named lists ${JSON.stringify(unknown)}, which is not an item`)
    if (note === "" && items.some(([, x, y]) => x === null || y === null))
      throw new BlockPropertyError("note", "scatter: say in note which items are left off for a missing measure")
    const keys = keysOf(items.map(([name]) => name))
    const known: readonly Known[] = items.flatMap(([name, x, y]: Plotted, at) =>
      x === null || y === null ? [] : [{ name, x, y, key: keys[at]! }],
    )
    if (known.length < rules.least)
      throw new BlockPropertyError(
        "items",
        `scatter: ${String(known.length)} items have both measures and a pattern needs ${String(rules.least)}; compare fewer items with the dot plot or bar block`,
      )
    const xs = niceTicks(known.map(({ x }) => x))
    const ys = niceTicks(known.map(({ y }) => y))
    const middle = xs.low + (xs.high - xs.low) * rules.half
    const span = { x: xs.high - xs.low, y: ys.high - ys.low }
    const lit = new Set(named)
    const drawn = known.toSorted((a, b) => Number(lit.has(a.name)) - Number(lit.has(b.name)))
    const plot: LayoutFrame = {
      type: "frame",
      name: "Plot",
      props: {
        sizing: { w: "fill", h: "fill" },
        layout: {
          mode: "plot",
          x: { kind: "linear", min: xs.low, max: xs.high },
          y: { kind: "linear", min: ys.low, max: ys.high },
          padding: none,
        },
      },
      children: [
        ...valueLabels(ys, kit),
        ...acrossLabels(xs, ys.low, kit),
        kit.part("reference-line", { name: "Zero across", orientation: "horizontal" }, { plot: { y: ys.low } }),
        kit.part("reference-line", { name: "Zero up", orientation: "vertical" }, { plot: { x: xs.low } }),
        ...(averages === "both" ? averageLines(known, kit) : []),
        ...known
          .filter(({ name }) => lit.has(name))
          .map((item) =>
            kit.part(
              "value-label",
              { name: `Name: ${item.key}`, text: item.name, side: sideFor(item, known, span, middle), from: "centre" },
              { plot: { x: item.x, y: item.y } },
            ),
          ),
        ...drawn.map(({ name, x, y, key }) =>
          kit.part(
            "point",
            { name: `Point: ${key}`, emphasis: named.length === 0 || lit.has(name) ? "default" : "muted" },
            { plot: { x, y } },
          ),
        ),
      ],
    }
    return {
      type: "frame",
      name: "Scatter chart",
      props: {
        box: {
          x: "{layout.margin.side}",
          y: "{layout.region.body.y}",
          w: "{layout.region.plot.w}",
          h: "{layout.region.body.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "column", gap: "{gap.group}", padding: none, align: "top-left" },
      },
      children: [
        chartHeader({ title, subtitle }, kit),
        {
          type: "frame",
          name: "Chart",
          props: {
            sizing: { w: "fill", h: "fill" },
            layout: { mode: "column", gap: "{gap.related}", padding: none, align: "top-left" },
          },
          children: [
            kit.part("label", { name: "Up title", text: up, emphasis: "muted", size: "caption" }),
            plot,
            {
              type: "frame",
              name: "Across title row",
              props: {
                sizing: { w: "fill", h: "hug" },
                layout: { mode: "row", gap: 0, padding: none, align: "top-right" },
              },
              children: [
                kit.part("label", {
                  name: "Across title",
                  text: across,
                  emphasis: "muted",
                  size: "caption",
                  align: "right",
                }),
              ],
            },
          ],
        },
        ...(note === "" ? [] : [kit.part("note", { name: "Note", text: note, emphasis: "muted", size: "small" })]),
      ],
    } satisfies LayoutFrame
  },
  advice: "Name fewer items, or show a third measure with the bubble block.",
})
