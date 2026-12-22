import {
  advise,
  BlockPropertyError,
  choice,
  counts,
  names,
  pick,
  type Row,
  series,
  text,
  keysOf,
} from "../../../tree/index.js"
import { niceTicks } from "../../../tree/index.js"
import {
  chartFrame,
  digitsOf,
  lastOf,
  lit,
  chartTimeAxis,
  pointValueClash,
  pointValueKits,
  pointValues,
  pointValuesProperty,
  valueRoom,
  shown,
  signed,
  subtitleMeaning,
  suffixMeaning,
  titleMeaning,
  chartValueAxis,
} from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceProperty } from "../../../families/charts/index.js"
import { plotFrame } from "../../../tree/index.js"

const rules = counts({ leastPeriods: 2, fewest: 6, most: 120, series: 4, seriesListed: 12 })

export const line = defineBlock({
  name: "line",
  evidence: ["One or more measures across many periods"],
  purpose: "Show a trend over many periods.",
  guidance:
    'Give six periods or more and up to four series. A causal claim needs a matched control as a second series and a marker at the period the change began. Keep series names short so the end labels fit. Values far from zero zoom to a marked axis; give axis "zero" when the claim is about the level. For values at the points, set values "key" (first, highest, lowest) or "all" rather than drawing labels.',
  layout: "plot",
  labelsApart: true,
  minimum: { w: "{sizing.line.minimum.w}", h: "{sizing.line.minimum.h}" },
  props: {
    title: text("Pilot stores convert 1.2 points more than control since the pilot", titleMeaning),
    subtitle: text("Store conversion rate by week, pilot and control stores, W1–W8, %", subtitleMeaning),
    periods: names(
      ["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8"],
      { min: rules.leastPeriods, max: rules.most },
      `different names in time order, ${String(rules.fewest)} or more reading best`,
    ),
    series: series(
      [
        ["Pilot stores", [3.1, 3.0, 3.2, 3.9, 4.2, 4.3, 4.4, 4.5]],
        ["Control stores", [3.0, 3.1, 3.1, 3.2, 3.3, 3.2, 3.3, 3.3]],
      ],
      { min: 1, max: rules.seriesListed },
    ),
    focus: pick(
      'the series the title is about, lit in the accent; leave it out to light the first series, or give "" to paint every line in the accent',
    ),
    marker: text("", 'the period a change began, or "" for no marker'),
    markerLabel: text("", "what began at the marker"),
    suffix: text("", suffixMeaning),
    gapSuffix: text(" pts", "text after the gap between two series' last values, such as pts"),
    axis: choice(["fit", "zero"], "fit"),
    values: pointValuesProperty,
    source: sourceProperty,
  },
  variants: [],
  fill: ({ values }, kit) => pointValueKits(values, kit),
  clash: pointValueClash,
  build: (
    {
      source,
      title,
      subtitle,
      periods,
      series: given,
      focus,
      marker,
      markerLabel,
      suffix,
      gapSuffix,
      axis,
      values: printed,
    },
    kit,
  ) => {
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
    if (marker === "" && markerLabel.trim() !== "")
      throw new BlockPropertyError(
        "markerLabel",
        "line: markerLabel names what began at the marker; give the marker period too",
      )
    if (periods.length < rules.fewest)
      advise(
        "periods",
        "block-count",
        `${String(periods.length)} periods are fewer than the ${String(rules.fewest)} a line reads well with. Add earlier periods, or compare them in a column block.`,
      )
    if (given.length > rules.series)
      advise(
        "series",
        "block-count",
        `${String(given.length)} series are more than the ${String(rules.series)} a line chart reads well with. Keep the ones the title compares, or give each its own panel in small multiples.`,
      )
    const ends: readonly Row[] = given.map(([name, values]) => [name, values[lastOf(values)]!])
    const emphasis = lit("line", ends, focus, "first")
    const lead = emphasis.focus
    const keys = keysOf(given.map(([name]) => name))
    const values = given.flatMap(([, each]) => each.flatMap((value) => (value === null ? [] : [value])))
    const digits = digitsOf(values)
    const least = Math.min(...values)
    const most = Math.max(...values)
    const zoomed =
      axis === "fit" &&
      least > 0 &&
      most > least &&
      (most - least) / most < kit.number("{layout.region.line.zoomShare}")
    const ticks = zoomed
      ? niceTicks([least - (most - least) * kit.number("{layout.region.line.zoomRoom}"), most], false)
      : niceTicks(values)
    const last = periods.length - 1
    const across = (i: number) => i / last
    const top = valueRoom(printed !== "ends", ticks.low, ticks.high, kit.number("{layout.region.line.valueRoom}"))
    const down = (value: number) => (top - value) / (top - ticks.low)
    const paired = given.length === 2 && given.every(([, each]) => each[last] !== null)
    const [first, other] = given.toSorted(([a], [b]) => Number(b === lead) - Number(a === lead))
    const gap = paired ? { a: first![1][last]!, b: other![1][last]! } : undefined
    return chartFrame(
      "Line chart",
      "{layout.region.body.w}",
      { title, subtitle, source },
      plotFrame(
        "Plot",
        {
          sizing: { w: "fill", h: "fill" },
          x: { kind: "linear", min: 0, max: last },
          y: { kind: "linear", min: ticks.low, max: top },
        },
        [
          chartValueAxis(ticks, kit, zoomed ? ticks.low : undefined, printed === "ends" ? "nonzero" : "none"),
          kit.part("value-axis", {
            side: "bottom",
            ticks: [],
            baseline: "default",
            baselineAt: zoomed ? ticks.low : 0,
            baselineName: zoomed ? "Axis line" : "Zero line",
          }),
          chartTimeAxis(periods, ticks.low, kit),
          ...(zoomed
            ? [
                kit.part(
                  "axis-break",
                  { name: "Axis break", orientation: "horizontal" },
                  { plot: { x: 0, y: ticks.low, align: "center-left" } },
                ),
              ]
            : []),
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
            .toSorted(([a], [b]) => Number(a === lead) - Number(b === lead))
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
          ...pointValues(
            given.map(([name, values], s) => ({ key: keys[s]!, values, emphasis: emphasis.mark(name) })),
            (value) => shown(value, digits, suffix),
            kit,
            printed === "key" && lead !== "" ? keys[given.findIndex(([name]) => name === lead)] : undefined,
          ),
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
