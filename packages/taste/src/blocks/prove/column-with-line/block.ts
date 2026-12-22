import { advise, BlockPropertyError, counts, names, series, text, keysOf } from "../../../tree/index.js"
import {
  chartFrame,
  zeroAxis,
  digitsOf,
  lastOf,
  noteMeaning,
  shown,
  subtitleMeaning,
  suffixMeaning,
  titleMeaning,
} from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceProperty } from "../../../families/charts/index.js"
import { plotFrame } from "../../../tree/index.js"

const half = 1 / 2
const rules = counts({ fewest: 3, most: 20, listed: 60 })

type Values = readonly (number | null)[]

const present = (values: Values) => values.flatMap((value) => (value === null ? [] : [value]))

function labelled(values: Values): readonly number[] {
  const drawn = values.flatMap((value, i) => (value === null ? [] : [i]))
  const most = (better: (a: number, b: number) => boolean) =>
    drawn.reduce((best, i) => (better(values[i]!, values[best]!) ? i : best))
  const picked = new Set([drawn[0]!, drawn.at(-1)!, most((a, b) => a > b), most((a, b) => a < b)])
  return [...picked].toSorted((a, b) => a - b)
}

function sideOf(values: Values, i: number): "above" | "below" {
  const value = values[i]!
  const near = [values[i - 1], values[i + 1]].flatMap((each) => (each === undefined || each === null ? [] : [each]))
  return near.some((each) => each > value) && !near.some((each) => each < value) ? "below" : "above"
}

export const columnWithLine = defineBlock({
  name: "column-with-line",
  evidence: ["Volumes, their parts or a related rate over time"],
  purpose: "Relate a quantity to a rate over time.",
  guidance:
    'Give 3 to 20 periods, one column series and one line series in different units, each named with its measure and unit, such as "Revenue, $M". A second line goes to a second chart on the same periods. A null value needs a note saying why.',
  layout: "plot",
  labelsApart: true,
  minimum: { w: "{sizing.columnWithLine.minimum.w}", h: "{sizing.columnWithLine.minimum.h}" },
  props: {
    title: text("Revenue grew 86% since 2018 as operating margin recovered to 18.9%", titleMeaning),
    subtitle: text("Group revenue and operating margin by year, 2018–2025", subtitleMeaning),
    periods: {
      ...names(["2018", "2019", "2020", "2021", "2022", "2023", "2024", "2025"], { min: 2, max: rules.listed }),
      type: `a list of 2 to ${String(rules.listed)} different periods, ${String(rules.fewest)} to ${String(rules.most)} reading best; two read better in the kpi or comparison block`,
    },
    columns: series([["Revenue, $M", [412, 455, 398, 486, 571, 634, 702, 768]]], { min: 1, max: 1 }),
    line: series([["Operating margin, %", [14.2, 15.1, 9.8, 13.6, 16.0, 17.4, 18.1, 18.9]]], { min: 1, max: 1 }),
    columnSuffix: text("", suffixMeaning),
    lineSuffix: text("%", "text after every line value, such as %"),
    note: text("", noteMeaning),
    source: sourceProperty,
  },
  variants: [],
  build: ({ source, title, subtitle, periods, columns, line, columnSuffix, lineSuffix, note }, kit) => {
    const [columnName, heights] = columns[0]!
    const [lineName, rates] = line[0]!
    for (const [field, values] of [
      ["columns", heights],
      ["line", rates],
    ] as const) {
      if (values.length !== periods.length)
        throw new BlockPropertyError(
          field,
          `column-with-line: give each series one value per period, ${String(periods.length)} values`,
        )
      if (present(values).length === 0)
        throw new BlockPropertyError(field, "column-with-line: give each series at least one value")
    }
    if (periods.length < rules.fewest)
      advise(
        "periods",
        "block-count",
        `${String(periods.length)} periods are fewer than the ${String(rules.fewest)} a column with line chart reads well with. Compare them in the kpi or comparison block.`,
      )
    if (periods.length > rules.most)
      advise(
        "periods",
        "block-count",
        `${String(periods.length)} periods are more than the ${String(rules.most)} a column with line chart reads well with. Combine them into longer periods, or use a line for each measure.`,
      )
    if (note === "" && [...heights, ...rates].includes(null))
      advise(
        "note",
        "block-form",
        "a period has no value, so its column stays empty or the line breaks there without a reason. Say in note why the value is missing.",
      )
    const low = Math.min(0, ...present(heights))
    const high = Math.max(0, ...present(heights))
    const reach = (high > low ? high - low : 1) / kit.number("{layout.region.columnWithLine.columnShare}")
    const top = low + reach
    const band = { from: top - reach * kit.number("{layout.region.columnWithLine.lineShare}"), to: top }
    const least = Math.min(...present(rates))
    const most = Math.max(...present(rates))
    const lineAt = (rate: number) =>
      band.from + (most > least ? (rate - least) / (most - least) : half) * (band.to - band.from)
    const across = (i: number) => (i + half) / periods.length
    const down = (y: number) => (top - y) / (top - low)
    const columnDigits = digitsOf(heights)
    const lineDigits = digitsOf(rates)
    const lastColumn = lastOf(heights)
    const lastPoint = lastOf(rates)
    const keys = keysOf(periods)
    return chartFrame(
      "Column with line chart",
      "{layout.region.body.w}",
      { title, subtitle, source, sourceBeforeNote: true },
      plotFrame(
        "Plot",
        {
          sizing: { w: "fill", h: "fill" },
          x: { kind: "band", count: periods.length, share: "{chart.stackShare}", max: "{chart.stackMax}" },
          y: { kind: "linear", min: low, max: top },
        },
        [
          ...heights.flatMap((height, i) =>
            height === null || height === 0
              ? []
              : [
                  kit.part(
                    "bar",
                    { name: `Column: ${keys[i]!}`, orientation: "vertical" },
                    { plot: { x: i, y: [0, height] } },
                  ),
                ],
          ),
          zeroAxis(kit, "horizontal"),
          kit.part("line", {
            name: "Line",
            on: "columns",
            points: rates.map((rate, i) => (rate === null ? null : [across(i), down(lineAt(rate))])),
          }),
          ...heights.flatMap((height, i) => {
            const key = keys[i]!
            const down = height !== null && height < 0
            return [
              ...(height === null
                ? []
                : [
                    kit.part(
                      "value-label",
                      {
                        name: `Value: ${key}`,
                        text: shown(height, columnDigits, columnSuffix),
                        side: down ? "below" : "above",
                      },
                      { plot: { x: i, y: height } },
                    ),
                  ]),
              kit.part(
                "label",
                {
                  name: `Name: ${key}`,
                  text: periods[i],
                  emphasis: "muted",
                  size: "caption",
                  side: down ? "above" : "below",
                },
                { plot: { x: [i - half, i + half], y: 0 } },
              ),
            ]
          }),
          ...labelled(rates).map((i) =>
            kit.part(
              "value-label",
              {
                name: `Point: ${keys[i]!}`,
                text: shown(rates[i]!, lineDigits, lineSuffix),
                side: sideOf(rates, i),
              },
              { plot: { x: i, y: lineAt(rates[i]!) } },
            ),
          ),
          kit.part(
            "label",
            { name: "Columns label", text: columnName, size: "caption", side: "right" },
            { plot: { x: "end", y: heights[lastColumn]! * half }, sizing: { w: "hug", h: "hug" } },
          ),
          kit.part(
            "label",
            { name: "Line label", text: lineName, size: "caption", side: "right" },
            { plot: { x: "end", y: lineAt(rates[lastPoint]!) }, sizing: { w: "hug", h: "hug" } },
          ),
        ],
      ),
      kit,
      note,
    )
  },
})
