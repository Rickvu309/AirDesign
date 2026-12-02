import { choice, rows, text, keysOf } from "../block-props.js"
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
} from "./chart.js"
import { defineBlock } from "./define-block.js"
import { barSeries, seriesBars, seriesCategories } from "./series-bars.js"
import { sourceProperty } from "./source-line.js"

export const bar = defineBlock({
  name: "bar",
  need: "prove",
  purpose: "Rank categories.",
  guidance: "Use short row names. The chart leaves room beside it for a takeaway or a second exhibit.",
  layout: "plot",
  minimum: { w: "{sizing.bar.minimum.w}", h: "{sizing.bar.minimum.h}" },
  props: {
    title: text("Germany brings in the most revenue", titleMeaning),
    subtitle: text("Group revenue by market, Europe, FY26, $M", subtitleMeaning),
    rows: rows([
      ["France", 268],
      ["Germany", 412],
      ["Spain", 164],
      ["United Kingdom", 231],
      ["Italy", 120],
      ["Other", 96],
    ]),
    focus: text("Germany", focusMeaning),
    order: order("ranked"),
    suffix: text("", suffixMeaning),
    source: sourceProperty,
    variant: choice(["single", "grouped", "stacked"], "single"),
    categories: seriesCategories,
    series: barSeries,
  },
  variants: ["single", "grouped", "stacked"],
  build: ({ source, title, subtitle, rows: given, focus, order, suffix, variant, categories, series }, kit) => {
    if (variant !== "single") {
      const stacked = variant === "stacked"
      const { plot, key } = seriesBars(
        {
          categories,
          series,
          suffix,
          orientation: "horizontal",
          mode: variant,
          groupShare: kit.number(stacked ? "{part.bar.stackShare}" : "{part.bar.groupShare}"),
          gapShare: stacked ? 0 : kit.number("{part.bar.seriesGapShare}"),
          preferredPlot: {
            width: kit.number("{part.bar.seriesPlotWidth}"),
            minMarkWidth: kit.number("{sizing.bar.minimum.w}"),
          },
          labelledShare: kit.number("{layout.region.seriesBars.labelledShare}"),
        },
        kit,
      )
      return chartFrame("Bar chart", "{layout.region.body.w}", { title, subtitle, source }, plot, kit, "", key)
    }
    const emphasis = lit("bar", given, focus)
    const shown = ordered(given, order)
    const values = printed(shown, suffix)
    const keys = keysOf(given.map(([name]) => name))
    return chartFrame(
      "Bar chart",
      "{layout.region.bar.w}",
      { title, subtitle, source },
      {
        type: "frame",
        name: "Plot",
        props: {
          sizing: { w: "fill", h: "fill" },
          layout: {
            mode: "plot",
            x: valueScale(shown),
            y: { kind: "band", count: shown.length, share: "{chart.barShare}", max: "{chart.barMax}" },
            padding: { t: 0, r: 0, b: 0, l: 0 },
          },
        },
        children: [
          ...shown.flatMap((row, i) => {
            const [name, value] = row
            const key = keys[given.indexOf(row)]!
            const left = value !== null && value < 0
            return [
              kit.part(
                "label",
                { name: `Name: ${key}`, text: name, size: "caption", side: left ? "right" : "left" },
                { plot: { x: 0, y: i }, sizing: { w: "hug", h: "hug", maxW: "{layout.region.barNames.w}" } },
              ),
              ...(value === null || value === 0
                ? []
                : [
                    kit.part(
                      "bar",
                      { name: `Bar: ${key}`, emphasis: emphasis.mark(name), orientation: "horizontal" },
                      { plot: { x: [0, value], y: i } },
                    ),
                  ]),
              kit.part(
                "value-label",
                {
                  name: `Value: ${key}`,
                  text: values[i],
                  emphasis: emphasis.value(row),
                  side: left ? "left" : "right",
                },
                { plot: { x: value ?? 0, y: i } },
              ),
            ]
          }),
          zeroAxis(kit, "vertical"),
        ],
      },
      kit,
    )
  },
})
