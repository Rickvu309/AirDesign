import { advise, BlockPropertyError, choice, filled, names, text, keysOf, counts } from "../../../tree/index.js"
import type { Child, Property } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { niceTicks } from "../../../tree/index.js"
import { subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { plotted, type Plotted } from "../../../plotted-property.js"
import { defineBlock } from "../../../families/kit/index.js"
import { measuresChart, measuresPlot, type Placed, quieterSide } from "../../../families/plots/index.js"
import { sourceProperty } from "../../../families/charts/index.js"

const rules = counts({ fewest: 2, least: 8, most: 500, named: 12 })

type Known = Placed

const fewer = (items: Property<readonly Plotted[]>): Property<readonly Plotted[]> => ({
  ...items,
  type: `${items.type}. ${String(rules.least)} or more read best. For fewer than ${String(rules.least)} items, use bubble when a third measure sizes each item, or positioning-map when one item is your offering among competitors`,
})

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

export const scatter = defineBlock({
  name: "scatter",
  evidence: ["Two or three measures that position each item"],
  purpose: "Show whether two measures move together, one point per item.",
  guidance:
    "Give eight items or more, each with two measures. Name in named only the items the message is about. Claim that the measures move together, not that one causes the other. A third measure goes to the bubble block.",
  layout: "plot",
  minimum: { w: "{sizing.scatter.minimum.w}", h: "{sizing.scatter.minimum.h}" },
  props: {
    title: text("Smaller stores sell more per square metre, except Bath", titleMeaning),
    subtitle: text("Sales per square metre against store size, 18 UK stores, FY25", subtitleMeaning),
    across: filled("Store size, thousand m²", "the measure across, with its unit"),
    up: filled("Sales per m², £ thousand", "the measure up, with its unit"),
    items: fewer(
      plotted(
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
        { min: rules.fewest, max: rules.most },
      ),
    ),
    named: names(
      ["Bath"],
      { min: 0, max: rules.most },
      `names of the items the message is about, drawn in colour and named beside their points; up to ${String(rules.named)} read best`,
    ),
    averages: choice(["both", "none"], "both"),
    note: text(
      "",
      'text under the chart naming items left off for a missing measure, such as "2 stores without data"; needed when a value is null',
    ),
    source: sourceProperty,
  },
  variants: [],
  build: ({ source, title, subtitle, across, up, items, named, averages, note }, kit) => {
    const unknown = named.find((name) => !items.some(([each]) => each === name))
    if (unknown !== undefined)
      throw new BlockPropertyError("named", `scatter: named lists ${JSON.stringify(unknown)}, which is not an item`)
    if (note === "" && items.some(([, x, y]) => x === null || y === null))
      throw new BlockPropertyError("note", "scatter: say in note which items are left off for a missing measure")
    const keys = keysOf(items.map(([name]) => name))
    const near = kit.number("{layout.region.twoMeasures.nearShare}")
    const known: readonly Known[] = items.flatMap(([name, x, y]: Plotted, at) =>
      x === null || y === null ? [] : [{ name, x, y, key: keys[at]! }],
    )
    if (known.length < rules.fewest)
      throw new BlockPropertyError("items", "scatter: give two items or more that have both measures")
    if (known.length < rules.least)
      advise(
        "items",
        "block-count",
        `${String(known.length)} items have both measures, and a pattern reads best with ${String(rules.least)} or more. Compare fewer items with the dot plot or bar block.`,
      )
    if (named.length > rules.named)
      advise(
        "named",
        "block-count",
        `${String(named.length)} named items are more than the ${String(rules.named)} that read well. Name only the items the message is about.`,
      )
    const xs = niceTicks(known.map(({ x }) => x))
    const ys = niceTicks(known.map(({ y }) => y))
    const lit = new Set(named)
    const drawn = known.toSorted((a, b) => Number(lit.has(a.name)) - Number(lit.has(b.name)))
    const plot = measuresPlot(
      xs,
      ys,
      () => [
        ...(averages === "both" ? averageLines(known, kit) : []),
        ...known
          .filter(({ name }) => lit.has(name))
          .map((item) =>
            kit.part(
              "value-label",
              {
                name: `Name: ${item.key}`,
                text: item.name,
                side: quieterSide(item, known, xs, ys, near),
                from: "centre",
              },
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
      kit,
    )
    return measuresChart(
      "Scatter chart",
      "{layout.region.plot.w}",
      { title, subtitle, source },
      { across, up },
      plot,
      kit,
      {
        note,
      },
    )
  },
  advice: "Name fewer items, or show a third measure with the bubble block.",
})
