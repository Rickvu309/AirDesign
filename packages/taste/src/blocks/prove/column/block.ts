import { advise, choice, pick, rows, text, keysOf } from "../../../tree/index.js"
import {
  changeBracket,
  changeMeaning,
  chartFrame,
  zeroAxis,
  lit,
  order,
  ordered,
  printed,
  subtitleMeaning,
  suffixMeaning,
  titleMeaning,
  valueScale,
} from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { barSeries, seriesBars, seriesCategories } from "../../../families/plots/index.js"
import { sourceProperty } from "../../../families/charts/index.js"
import { plotFrame } from "../../../tree/index.js"

const half = 1 / 2

export const column = defineBlock({
  name: "column",
  evidence: ["One value for each time period"],
  purpose: "Chart values over time.",
  layout: "plot",
  labelsApart: true,
  minimum: ({ variant }) => ({
    w: variant === "grouped" ? "{sizing.column.minimum.grouped.w}" : "{sizing.column.minimum.w}",
    h: "{sizing.column.minimum.h}",
  }),
  props: {
    title: text("Revenue rose every quarter to $59M in Q4 26", titleMeaning),
    subtitle: text("Group revenue by quarter, Q1 25–Q4 26, $M", subtitleMeaning),
    rows: rows([
      ["Q1 25", 38],
      ["Q2 25", 41],
      ["Q3 25", 43],
      ["Q4 25", 46],
      ["Q1 26", 48],
      ["Q2 26", 52],
      ["Q3 26", 55],
      ["Q4 26", 59],
    ]),
    focus: pick(
      'the column the title is about, lit in the accent; leave it out to light the last column, or give "" to paint every column in the accent',
    ),
    change: text("", changeMeaning),
    order: order("given"),
    suffix: text("", suffixMeaning),
    source: sourceProperty,
    variant: choice(["single", "grouped"], "single"),
    categories: seriesCategories,
    series: barSeries,
  },
  variants: ["single", "grouped"],
  build: ({ source, title, subtitle, rows: given, focus, change, order, suffix, variant, categories, series }, kit) => {
    if (variant !== "single") {
      if (change.trim() !== "")
        advise(
          "change",
          "block-form",
          "the change bracket draws only on the single variant, so it is left out here. Say the change in the title, or use the single variant.",
        )
      const { plot, key } = seriesBars(
        {
          categories,
          series,
          suffix,
          orientation: "vertical",
          mode: "grouped",
          groupShare: kit.number("{part.bar.columnGroupShare}"),
          gapShare: kit.number(
            series.length === 2
              ? "{layout.region.seriesBars.scenarioGapShare}"
              : "{layout.region.seriesBars.innerGapShare}",
          ),
        },
        kit,
      )
      return chartFrame("Column chart", "{layout.region.body.w}", { title, subtitle, source }, plot, kit, "", key)
    }
    const emphasis = lit("column", given, focus, "last")
    const shown = ordered(given, order)
    const values = printed(shown, suffix)
    const known = shown.flatMap(([, value], at) => (value === null ? [] : [{ at, value }]))
    const spans = known.length > 1
    if (change.trim() !== "" && !spans)
      advise(
        "change",
        "block-form",
        "the change bracket needs two columns with values, so it is left out. Add the column to compare with, or leave change empty.",
      )
    const keys = keysOf(given.map(([name]) => name))
    const { scale } = valueScale(shown)
    return chartFrame(
      "Column chart",
      "{layout.region.body.w}",
      { title, subtitle, source },
      plotFrame(
        "Plot",
        {
          sizing: {
            w: "fill",
            h: "fill",
            ...(source.trim() === "" ? {} : { maxW: "{layout.region.column.sourcedPlotWidth}" }),
          },
          x: { kind: "band", count: shown.length, share: "{chart.barShare}", max: "{chart.columnMax}" },
          y: scale,
        },
        [
          ...shown.flatMap((row, i) => {
            const [name, value] = row
            const key = keys[given.indexOf(row)]!
            const down = value !== null && value < 0
            return [
              ...(value === null || value === 0
                ? []
                : [
                    kit.part(
                      "bar",
                      { name: `Column: ${key}`, emphasis: emphasis.mark(name), orientation: "vertical" },
                      { plot: { x: i, y: [0, value] } },
                    ),
                  ]),
              kit.part(
                "value-label",
                {
                  name: `Value: ${key}`,
                  text: values[i],
                  emphasis: emphasis.value(row),
                  side: down ? "below" : "above",
                },
                { plot: { x: i, y: value ?? 0 } },
              ),
              kit.part(
                "label",
                {
                  name: `Name: ${key}`,
                  text: name,
                  emphasis: "muted",
                  size: "caption",
                  side: down ? "above" : "below",
                },
                { plot: { x: [i - half, i + half], y: 0 } },
              ),
            ]
          }),
          zeroAxis(kit, "horizontal"),
          ...changeBracket(
            kit,
            {
              block: "column",
              words: spans ? change : "",
              from: known[0]?.value ?? 0,
              to: known.at(-1)?.value ?? 0,
              intervals: (known.at(-1)?.at ?? 0) - (known[0]?.at ?? 0),
              suffix,
            },
            shown.length - 1,
            scale.max,
          ),
        ],
      ),
      kit,
    )
  },
})
