import { choice, rows, text, keysOf } from "../../../block-props.js"
import {
  chartFrame,
  zeroAxis,
  focusMeaning,
  lit,
  order,
  ordered,
  printed,
  subtitleMeaning,
  suffixMeaning,
  titleMeaning,
  valueScale,
} from "../../../families/charts/chart.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { barSeries, seriesBars, seriesCategories } from "../../../families/plots/series-bars.js"
import { sourceProperty } from "../../../families/charts/source-line.js"
import { plotFrame } from "../../../block-tree.js"

const half = 1 / 2

export const column = defineBlock({
  name: "column",
  evidence: ["One value for each time period"],
  purpose: "Chart values over time.",
  layout: "plot",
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
    focus: text("Q4 26", focusMeaning),
    order: order("given"),
    suffix: text("", suffixMeaning),
    source: sourceProperty,
    variant: choice(["single", "grouped"], "single"),
    categories: seriesCategories,
    series: barSeries,
  },
  variants: ["single", "grouped"],
  build: ({ source, title, subtitle, rows: given, focus, order, suffix, variant, categories, series }, kit) => {
    if (variant !== "single") {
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
    const emphasis = lit("column", given, focus)
    const shown = ordered(given, order)
    const values = printed(shown, suffix)
    const keys = keysOf(given.map(([name]) => name))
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
          y: valueScale(shown),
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
        ],
      ),
      kit,
    )
  },
})
