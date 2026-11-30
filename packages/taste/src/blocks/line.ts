import { BlockPropertyError, blockRules, names, type Row, series, text } from "../block-props.js"
import { niceTicks } from "../nice-ticks.js"
import { chartFrame, digitsOf, lit, shown, signed, subtitleMeaning, suffixMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./definition.js"

const rules = blockRules({ periodNames: 12 })

const lastOf = (values: readonly (number | null)[]) => values.findLastIndex((value) => value !== null)

function namedPeriods(count: number): ReadonlySet<number> {
  const every = Math.ceil(count / rules.periodNames)
  const last = count - 1
  const named = Array.from({ length: count }, (_, i) => i).filter(
    (i) => i === last || (i % every === 0 && last - i >= every),
  )
  return new Set(named)
}

export const line = defineBlock({
  name: "line",
  need: "prove",
  purpose: "Show a trend over many periods.",
  guidance:
    "Give six periods or more and up to four series. A causal claim needs a matched control as a second series and a marker at the period the change began. Keep series names short so the end labels fit.",
  layout: "plot",
  minimum: blockRules({ w: 624, h: 560 }),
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
  },
  variants: [],
  build: ({ title, subtitle, periods, series: given, focus, marker, markerLabel, suffix, gapSuffix }, kit) => {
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
    const values = given.flatMap(([, each]) => each.flatMap((value) => (value === null ? [] : [value])))
    const digits = digitsOf(values)
    const ticks = niceTicks(values)
    const last = periods.length - 1
    const shownPeriods = namedPeriods(periods.length)
    const across = (i: number) => i / last
    const down = (value: number) => (ticks.high - value) / (ticks.high - ticks.low)
    const paired = given.length === 2 && given.every(([, each]) => each[last] !== null)
    const [lead, other] = given.toSorted(([a], [b]) => Number(b === focus) - Number(a === focus))
    const gap = paired ? { a: lead![1][last]!, b: other![1][last]! } : undefined
    return chartFrame(
      "Line chart",
      "{layout.region.body.w}",
      { title, subtitle },
      {
        type: "frame",
        name: "Plot",
        props: {
          sizing: { w: "fill", h: "fill" },
          layout: {
            mode: "plot",
            x: { kind: "linear", min: 0, max: last },
            y: { kind: "linear", min: ticks.low, max: ticks.high },
            padding: { t: 0, r: 0, b: 0, l: 0 },
          },
        },
        children: [
          ...ticks.at.flatMap((tick, i) => [
            ...(tick === 0 ? [] : [kit.part("gridline", { name: `Gridline ${String(i + 1)}` }, { plot: { y: tick } })]),
            kit.part(
              "label",
              {
                name: `Tick ${String(i + 1)}`,
                text: ticks.printed[i],
                emphasis: "muted",
                size: "caption",
                side: "left",
              },
              { plot: { x: "start", y: tick }, sizing: { w: "hug", h: "hug" } },
            ),
          ]),
          kit.part("reference-line", { name: "Zero line", orientation: "horizontal" }, { plot: { y: 0 } }),
          ...periods.flatMap((period, i) =>
            shownPeriods.has(i)
              ? [
                  kit.part(
                    "label",
                    {
                      name: `Period ${String(i + 1)}`,
                      text: period,
                      emphasis: "muted",
                      size: "caption",
                      side: "below",
                    },
                    { plot: { x: i, y: ticks.low } },
                  ),
                ]
              : [],
          ),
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
            .map(([name, values]) =>
              kit.part("line", {
                name: `Series ${String(given.findIndex(([each]) => each === name) + 1)}`,
                emphasis: emphasis.mark(name),
                points: values.map((value, i) => (value === null ? null : [across(i), down(value)])),
              }),
            ),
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
              "label",
              {
                name: `Label ${String(s + 1)}`,
                text: `**${shown(values[lastOf(values)]!, digits, suffix)}** ${name}`,
                size: "caption",
                side: "right",
              },
              { plot: { x: "end", y: values[lastOf(values)]! }, sizing: { w: "hug", h: "hug" } },
            ),
          ),
          ...(gap === undefined
            ? []
            : [
                kit.part(
                  "label",
                  {
                    name: "Gap label",
                    text: `**${signed(gap.a - gap.b, digits, gapSuffix)}**`,
                    emphasis: "emphasised",
                    size: "caption",
                    side: "right",
                  },
                  { plot: { x: "end", y: (gap.a + gap.b) / 2 }, sizing: { w: "hug", h: "hug" } },
                ),
              ]),
        ],
      },
      kit,
    )
  },
})
