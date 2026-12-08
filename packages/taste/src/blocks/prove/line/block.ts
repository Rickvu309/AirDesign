import { BlockPropertyError, names, type Row, series, text, keysOf } from "../../../block-props.js"
import { niceTicks } from "../../../nice-ticks.js"
import {
  chartFrame,
  digitsOf,
  lastOf,
  lit,
  chartTimeAxis,
  shown,
  signed,
  subtitleMeaning,
  suffixMeaning,
  titleMeaning,
  chartValueAxis,
} from "../../../families/charts/chart.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { sourceProperty } from "../../../families/charts/source-line.js"
import { plotFrame } from "../../../block-tree.js"

export const line = defineBlock({
  name: "line",
  evidence: ["One or more measures across many periods"],
  purpose: "Show a trend over many periods.",
  guidance:
    "Give six periods or more and up to four series. A causal claim needs a matched control as a second series and a marker at the period the change began. Keep series names short so the end labels fit.",
  layout: "plot",
  minimum: { w: "{sizing.line.minimum.w}", h: "{sizing.line.minimum.h}" },
  props: {
    title: text("Pilot stores convert 1.2 points more than control since the pilot", titleMeaning),
    subtitle: text("Store conversion rate by week, pilot and control stores, W1–W8, %", subtitleMeaning),
    periods: names(["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8"], { min: 6, max: 120 }),
    series: series(
      [
        ["Pilot stores", [3.1, 3.0, 3.2, 3.9, 4.2, 4.3, 4.4, 4.5]],
        ["Control stores", [3.0, 3.1, 3.1, 3.2, 3.3, 3.2, 3.3, 3.3]],
      ],
      { min: 1, max: 4 },
    ),
    focus: text("Pilot stores", 'the series the title is about, or "" to paint every line in the accent'),
    marker: text("W4", 'the period a change began, or "" for no marker'),
    markerLabel: text("Pilot starts", "what began at the marker"),
    suffix: text("", suffixMeaning),
    gapSuffix: text(" pts", "text after the gap between two series' last values, such as pts"),
    source: sourceProperty,
  },
  variants: [],
  build: ({ source, title, subtitle, periods, series: given, focus, marker, markerLabel, suffix, gapSuffix }, kit) => {
    if (given.some(([, values]) => values.length !== periods.length))
      throw new BlockPropertyError(
        "series",
        `line: give each series one value per period, ${String(periods.length)} values`,
      )
    if (given.some(([, values]) => lastOf(values) === -1))
      throw new BlockPropertyError("series", "line: give each series at least one value")
    if (marker !== "" && !periods.includes(marker))
      throw new BlockPropertyError(
        "marker",
        `line: marker must be "" or one of ${periods.map((each) => JSON.stringify(each)).join(", ")}`,
      )
    const ends: readonly Row[] = given.map(([name, values]) => [name, values[lastOf(values)]!])
    const emphasis = lit("line", ends, focus)
    const keys = keysOf(given.map(([name]) => name))
    const values = given.flatMap(([, each]) => each.flatMap((value) => (value === null ? [] : [value])))
    const digits = digitsOf(values)
    const ticks = niceTicks(values)
    const last = periods.length - 1
    const across = (i: number) => i / last
    const down = (value: number) => (ticks.high - value) / (ticks.high - ticks.low)
    const paired = given.length === 2 && given.every(([, each]) => each[last] !== null)
    const [lead, other] = given.toSorted(([a], [b]) => Number(b === focus) - Number(a === focus))
    const gap = paired ? { a: lead![1][last]!, b: other![1][last]! } : undefined
    return chartFrame(
      "Line chart",
      "{layout.region.body.w}",
      { title, subtitle, source },
      plotFrame(
        "Plot",
        {
          sizing: { w: "fill", h: "fill" },
          x: { kind: "linear", min: 0, max: last },
          y: { kind: "linear", min: ticks.low, max: ticks.high },
        },
        [
          chartValueAxis(ticks, kit),
          kit.part("value-axis", {
            side: "bottom",
            ticks: [],
            baseline: "default",
            baselineAt: 0,
            baselineName: "Zero line",
          }),
          chartTimeAxis(periods, ticks.low, kit),
          ...(marker === ""
            ? []
            : [
                kit.part(
                  "reference-line",
                  { name: "Marker", orientation: "vertical" },
                  { plot: { x: periods.indexOf(marker) } },
                ),
                kit.part(
                  "threshold-label",
                  { name: "Marker label", text: markerLabel },
                  { plot: { x: periods.indexOf(marker), y: "start" } },
                ),
              ]),
          ...given
            .toSorted(([a], [b]) => Number(a === focus) - Number(b === focus))
            .map((each) => {
              const [name, values] = each
              return kit.part("line", {
                name: `Series: ${keys[given.indexOf(each)]!}`,
                emphasis: emphasis.mark(name),
                points: values.map((value, i) => (value === null ? null : [across(i), down(value)])),
              })
            }),
          ...(gap === undefined
            ? []
            : [
                kit.part(
                  "reference-line",
                  { name: "Gap", emphasis: "emphasised", orientation: "vertical" },
                  { plot: { x: last, y: [gap.b, gap.a] } },
                ),
              ]),
          ...given.map(([name, values], s) =>
            kit.part(
              "value-label",
              {
                name: `Label: ${keys[s]!}`,
                text: `**${shown(values[lastOf(values)]!, digits, suffix)}** ${name}`,
                from: "series",
                fit: "wrap",
                side: "right",
              },
              { plot: { x: "end", y: values[lastOf(values)]! }, sizing: { w: "hug", h: "hug" } },
            ),
          ),
          ...(gap === undefined
            ? []
            : [
                kit.part(
                  "value-label",
                  {
                    name: "Gap label",
                    text: `**${signed(gap.a - gap.b, digits, gapSuffix)}**`,
                    emphasis: "emphasised",
                    from: "series",
                    fit: "wrap",
                    ink: "accent",
                    side: "right",
                  },
                  { plot: { x: "end", y: (gap.a + gap.b) / 2 }, sizing: { w: "hug", h: "hug" } },
                ),
              ]),
        ],
      ),
      kit,
    )
  },
})
