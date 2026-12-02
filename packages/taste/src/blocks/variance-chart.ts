import { BlockPropertyError, choice, keysOf, rows, text, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { chartFrame, digitsOf, order, ordered, signed, suffixMeaning, titleMeaning, valueScale } from "./chart.js"
import { defineBlock } from "./define-block.js"
import { sourceProperty } from "./source-line.js"

const rules = counts({ fewest: 2, most: 30 })
const none = { t: 0, r: 0, b: 0, l: 0 } as const
const noValue = "n/a"

const subtitleMeaning =
  'text naming the measure, scope, period and unit, and what each gap is measured against, such as "Revenue against plan by market, Europe, FY26, $M"'

export const varianceChart = defineBlock({
  name: "variance-chart",
  need: "prove",
  purpose: "Show where results beat or missed a plan, budget or past period.",
  guidance:
    "Give each item's gap to its reference: actual minus plan, budget or the prior period, in the measure's unit. Name the reference in the subtitle or title, such as against plan. Set better to lower for a cost or a time, so a rise paints as bad. Leave the value null when there is no figure. When the gaps add up to a total, use the waterfall block; to show the actual and the target themselves, use target against actual.",
  layout: "plot",
  minimum: { w: "{sizing.varianceChart.minimum.w}", h: "{sizing.varianceChart.minimum.h}" },
  props: {
    title: text("Four markets beat their revenue plan; the United Kingdom missed it by $9.6M", titleMeaning),
    subtitle: text("Revenue against plan by market, Europe, FY26, $M", subtitleMeaning),
    rows: rows([
      ["Germany", 8.2],
      ["France", 2.6],
      ["United Kingdom", -9.6],
      ["Spain", -1.8],
      ["Italy", -4.3],
      ["Benelux", 0.9],
      ["Nordics", 5.1],
    ]),
    better: choice(["higher", "lower"], "higher"),
    order: order("ranked"),
    suffix: text("", suffixMeaning),
    source: sourceProperty,
  },
  variants: [],
  build: ({ source, title, subtitle, rows: given, better, order, suffix }, kit) => {
    if (given.length < rules.fewest)
      throw new BlockPropertyError(
        "rows",
        "variance chart: one gap is a single figure. Show it with the KPI block and a delta, or give two items or more.",
      )
    if (given.length > rules.most)
      throw new BlockPropertyError(
        "rows",
        `variance chart: you gave ${String(given.length)} items and a variance chart reads with at most ${String(rules.most)}. Group them, or show them in a table.`,
      )
    const shown = ordered(given, order)
    const keys = keysOf(given.map(([name]) => name))
    const keyOf = (at: number) => keys[given.indexOf(shown[at]!)]!
    const digits = digitsOf(given.map(([, value]) => value))
    const gain = better === "higher" ? "positive" : "negative"
    const loss = better === "higher" ? "negative" : "positive"
    const names: readonly Child[] = shown.map(([name], i) =>
      kit.part(
        "label",
        { name: `Name: ${keyOf(i)}`, text: name, size: "caption", align: "right" },
        { plot: { x: [0, 1], y: i } },
      ),
    )
    const marks: readonly Child[] = shown.flatMap(([, value], i) => {
      const key = keyOf(i)
      const left = value !== null && value < 0
      return [
        ...(value === null || value === 0
          ? []
          : [
              kit.part(
                "bar",
                { name: `Bar: ${key}`, orientation: "horizontal", tone: left ? loss : gain },
                { plot: { x: [0, value], y: i } },
              ),
            ]),
        kit.part(
          "value-label",
          {
            name: `Value: ${key}`,
            text: value === null ? noValue : value === 0 ? "0" : signed(value, digits, suffix),
            emphasis: value === null ? "muted" : "default",
            side: left ? "left" : "right",
          },
          { plot: { x: value ?? 0, y: i } },
        ),
      ]
    })
    return chartFrame(
      "Variance chart",
      "{layout.region.body.w}",
      { title, subtitle, source },
      {
        type: "frame",
        name: "Chart",
        props: {
          sizing: { w: "fill", h: "fill" },
          layout: { mode: "grid", columns: ["hug", { fr: 1 }], rows: [{ fr: 1 }], gap: "{gap.group}", padding: none },
        },
        children: [
          {
            type: "frame",
            name: "Names",
            props: {
              cell: { row: 0, col: 0 },
              box: { x: 0, y: 0, w: "{layout.region.barNames.w}", h: 0, rotation: 0, flipH: false, flipV: false },
              sizing: { w: "fixed", h: "fill" },
              layout: {
                mode: "plot",
                x: { kind: "linear", min: 0, max: 1 },
                y: { kind: "band", count: shown.length, share: 1 },
                padding: none,
              },
            },
            children: names,
          },
          {
            type: "frame",
            name: "Plot",
            props: {
              cell: { row: 0, col: 1 },
              sizing: { w: "fill", h: "fill" },
              layout: {
                mode: "plot",
                x: valueScale(shown),
                y: { kind: "band", count: shown.length, share: "{chart.barShare}", max: "{chart.barMax}" },
                padding: none,
              },
            },
            children: [
              ...marks,
              kit.part(
                "reference-line",
                { name: "Zero line", orientation: "vertical" },
                { plot: { x: 0, align: "center-right" } },
              ),
            ],
          },
        ],
      },
      kit,
    )
  },
  advice: "Group small items, or show them in a table.",
})
