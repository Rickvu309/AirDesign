import { choice, pick, rows, text, keysOf } from "../../../tree/index.js"
import { type Place, originBox, plotFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import {
  chartFrame,
  digitsOf,
  zeroAxis,
  lit,
  order,
  ordered,
  printed,
  roundedNote,
  shown as printedValue,
  subtitleMeaning,
  suffixMeaning,
  titleMeaning,
  valueScale,
} from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import {
  barSeries,
  preferredPlotWidth,
  seriesBarWidths,
  seriesBars,
  seriesCategories,
} from "../../../families/plots/index.js"
import { sourceProperty } from "../../../families/charts/index.js"

const variants = ["single", "grouped", "stacked", "100%"] as const

const seriesPlot = (kit: Kit) => ({
  width: kit.number("{part.bar.seriesPlotWidth}"),
  minMarkWidth: kit.number("{sizing.bar.minimum.w}"),
})

export const bar = defineBlock({
  name: "bar",
  evidence: ["One measure for named groups"],
  purpose: "Rank categories. Compare multiple series across categories with horizontal bars.",
  guidance:
    "Use `single` to rank one value per category, `grouped` to compare series within each category, `stacked` to compare totals and their components, and `100%` to compare component shares. Give `rows` for `single`. For the other variants, give 2 to 8 categories and 2 to 4 series, with one value or null per category in each series. Use `grouped` for negative values. A zero or incomplete total has no percentage bar. Use short row names and give multiple series the full body width. Shorten labels or split a crowded chart. The single-series chart leaves room beside it for a takeaway or a second exhibit. Use a table when exact values matter more than the visual comparison.",
  layout: "plot",
  fitWidth: true,
  minimum: ({ variant, categories, series, suffix }, _form, kit) => {
    const w = "{sizing.bar.minimum.w}"
    const h = "{sizing.bar.minimum.h}"
    if (variant === "single") return { w, h }
    if (variant !== "stacked") {
      const input = { categories, series, suffix, orientation: "horizontal", mode: variant } as const
      const plotWidth = preferredPlotWidth(seriesBarWidths(input, kit, Infinity), seriesPlot(kit))
      if (variant === "grouped") return { w: Math.ceil(plotWidth), h }
      const keyEntryWidth = Math.max(...series.map(([name]) => kit.seriesKeyEntryWidth(name)))
      return { w: Math.ceil(Math.max(plotWidth, keyEntryWidth)), h }
    }
    const digits = digitsOf(series.flatMap(([, values]) => values))
    const categoryWidth = Math.max(...categories.map((name) => kit.labelSize(name).w))
    const totalWidth = Math.max(
      ...categories.map((_, at) => {
        const values = series.map(([, values]) => values[at] ?? null)
        const total = values.reduce<number>((sum, value) => sum + (value ?? 0), 0)
        return kit.labelSize(values.includes(null) ? "Incomplete" : printedValue(total, digits, suffix)).w
      }),
    )
    const labelWidth = series.reduce((sum, [name, values]) => {
      const width = Math.max(
        0,
        ...values.flatMap((value) =>
          value === null || value === 0 ? [] : [kit.labelSize(`${name}  ${printedValue(value, digits, suffix)}`).w],
        ),
      )
      return sum + width
    }, 0)
    const gap = kit.number("{gap.related}")
    return { w: Math.max(kit.number(w), Math.ceil(categoryWidth + labelWidth + totalWidth + 2 * gap)), h }
  },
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
    focus: pick(
      'the bar the title is about, lit in the accent; leave it out to light the largest bar, or give "" to paint every bar in the accent',
    ),
    order: order("ranked"),
    suffix: text("", suffixMeaning),
    source: sourceProperty,
    variant: choice(variants, "single"),
    categories: seriesCategories,
    series: barSeries,
  },
  variants,
  build: (
    { source, title, subtitle, rows: given, focus, order, suffix, variant, categories, series },
    kit,
    _form,
    width,
  ) => {
    if (variant !== "single") {
      const stacked = variant !== "grouped"
      const { plot, key } = seriesBars(
        {
          categories,
          series,
          suffix,
          orientation: "horizontal",
          mode: variant,
          groupShare: kit.number(stacked ? "{part.bar.stackShare}" : "{part.bar.groupShare}"),
          gapShare: stacked ? 0 : kit.number("{part.bar.seriesGapShare}"),
          preferredPlot: seriesPlot(kit),
          labelledShare: kit.number("{layout.region.seriesBars.labelledShare}"),
        },
        kit,
      )
      return chartFrame(
        "Bar chart",
        "{layout.region.body.w}",
        { title, subtitle, source, sourceBeforeNote: true },
        plot,
        kit,
        variant === "100%"
          ? roundedNote(categories.map((_, at) => series.map(([, values]) => Math.max(0, values[at] ?? 0))))
          : "",
        key,
      )
    }
    const emphasis = lit("bar", given, focus, "largest")
    const shown = ordered(given, order)
    const values = printed(shown, suffix)
    const keys = keysOf(given.map(([name]) => name))
    const chartWidth = kit.number("{layout.region.bar.w}")
    const nameColumn = kit.number("{layout.region.bar.nameColumn}")
    const wideChart = nameColumn > 0 && (width ?? Infinity) >= chartWidth
    const nameWidth = wideChart ? nameColumn : kit.number("{layout.region.barNames.w}")
    const twoLines = 2 * kit.labelSize("Ag", "body").h
    const nameSize =
      wideChart ||
      (width ?? Infinity) < kit.number("{layout.region.bar.compactWidth}") ||
      shown.some(([name]) => kit.labelSize(name, "body", nameWidth).h > twoLines)
        ? "caption"
        : "regular"
    const nameBox: Place = wideChart
      ? { box: originBox(nameWidth, 0), sizing: { w: "fixed", h: "hug" } }
      : { sizing: { w: "hug", h: "hug", maxW: "{layout.region.barNames.w}" } }
    const { scale, cut } = valueScale(shown, {
      ratio: kit.number("{chart.cutRatio}"),
      headroom: kit.number("{chart.cutHeadroom}"),
    })
    const reach = (value: number) => (cut === undefined ? value : Math.min(value, cut.top))
    return chartFrame(
      "Bar chart",
      "{layout.region.bar.w}",
      { title, subtitle, source },
      plotFrame(
        "Plot",
        {
          sizing: { w: "fill", h: "fill" },
          x: scale,
          y: { kind: "band", count: shown.length, share: "{chart.barShare}", max: "{chart.barMax}" },
        },
        [
          ...shown.flatMap((row, i) => {
            const [name, value] = row
            const key = keys[given.indexOf(row)]!
            const left = value !== null && value < 0
            return [
              kit.part(
                "label",
                { name: `Name: ${key}`, text: name, size: nameSize, side: left ? "right" : "left" },
                { ...nameBox, plot: { x: 0, y: i } },
              ),
              ...(value === null || value === 0
                ? []
                : [
                    kit.part(
                      "bar",
                      { name: `Bar: ${key}`, emphasis: emphasis.mark(name), orientation: "horizontal" },
                      { plot: { x: [0, reach(value)], y: i } },
                    ),
                  ]),
              ...(cut?.name === name
                ? [
                    kit.part(
                      "axis-break",
                      { name: `Axis break: ${key}`, orientation: "vertical" },
                      { plot: { x: cut.at, y: i, align: "center-center" }, sizing: { w: "fixed", h: "fill" } },
                    ),
                  ]
                : []),
              kit.part(
                "value-label",
                {
                  name: `Value: ${key}`,
                  text: values[i],
                  emphasis: emphasis.value(row),
                  side: left ? "left" : "right",
                },
                { plot: { x: reach(value ?? 0), y: i } },
              ),
            ]
          }),
          zeroAxis(kit, "vertical"),
        ],
      ),
      kit,
    )
  },
})
