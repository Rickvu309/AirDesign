import { BlockPropertyError, choice, filled, reference, rows, text, counts } from "../block-props.js"
import { fixedFacts } from "../fixed-facts.js"
import type { LayoutFrame } from "../block-tree.js"
import { rampFill } from "../ramps.js"
import { digitsOf, shown, subtitleMeaning, suffixMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"
import { heatScale } from "./heat-scale.js"
import { flat, geography, hug, mapExtent, mapFrame, mapPlot, regionMark, regionsOf } from "./map.js"

const rules = counts({ least: 3 })

function bandsOf(values: readonly number[], midpoint: number | null, suffix: string) {
  const digits = Math.min(fixedFacts.valueMapFractionDigits, Math.max(1, digitsOf(values), digitsOf([midpoint])))
  const { ramp, ranges, stepOf } = heatScale(values, midpoint, digits)
  const printed = (value: number) => shown(value, digits, suffix)
  const interval = ([low, high]: readonly [number, number]) =>
    low === high ? printed(low) : `${shown(low, digits, "")} to ${printed(high)}`

  if (ramp === "sequential") {
    return { ramp, labels: ranges.map(interval), fillOf: (value: number) => rampFill(ramp, stepOf(value)) }
  }

  const [low, high] = ranges[0]!
  const cut = Number(((low + high) / 2).toFixed(digits))
  return {
    ramp,
    labels: [
      interval([low, cut]),
      `Above ${shown(cut, digits, "")} to ${printed(high)}`,
      ...ranges.slice(1).map(interval),
    ],
    fillOf: (value: number) =>
      stepOf(value) === 1 && value > cut ? ("diverging lower" as const) : rampFill(ramp, stepOf(value)),
  }
}

export const valueMap = defineBlock({
  name: "value-map",
  need: "prove",
  purpose: "Show where a rate, share, density or rate of change runs high and low.",
  guidance:
    "Use one standardized measure and name the geographic pattern in the title. For change across two periods, compute one rate of change per area and name the periods. UK maps show all 12 regions. For countries, list the areas to draw and use null for no data. Use a bar chart for fewer than three measured areas and a bubble map for raw counts.",
  layout: "plot",
  minimum: {
    regular: { w: "{sizing.valueMap.minimum.regular.w}", h: "{sizing.valueMap.minimum.regular.h}" },
    compact: { w: "{sizing.valueMap.minimum.compact.w}", h: "{sizing.valueMap.minimum.compact.h}" },
  },
  forms: ["regular", "compact"],
  props: {
    title: text("Working from home peaks in South East England", titleMeaning),
    subtitle: text("Employees mainly working from home by United Kingdom region, 2025, %", subtitleMeaning),
    geography: choice(geography, "uk"),
    quantity: choice(["rate", "share", "density", "change", "count"], "share"),
    measure: filled("Employees, %", "the standardized measure shown in the key"),
    suffix: text("%", suffixMeaning),
    rates: {
      ...rows([
        ["TLC", 18.2],
        ["TLD", 20.1],
        ["TLE", 19.8],
        ["TLF", 20.8],
        ["TLG", 21.9],
        ["TLH", 25.6],
        ["TLI", 31.8],
        ["TLJ", 36.4],
        ["TLK", 27.3],
        ["TLL", 18.8],
        ["TLM", 22.7],
        ["TLN", null],
      ]),
      type: "a list of [code, value] pairs with distinct area codes, ITL125CD for UK regions or ADM0_A3 for Natural Earth countries, and a number or null for missing data",
    },
    midpoint: reference(null, "a meaningful pivot such as 0 for no change, or null for one scale from low to high"),
    source: text(
      "Northfield Research, Work Location Survey, 2025",
      "the source of the data, or empty for boundary attribution alone",
    ),
  },
  variants: [],
  build: ({ title, subtitle, geography, quantity, measure, suffix, rates, midpoint, source }, kit, form) => {
    if (quantity === "count")
      throw new BlockPropertyError("quantity", "Map a rate, share or density. Use a bubble map for raw counts.")
    const values = rates.flatMap(([, value]) => (value === null ? [] : [value]))
    if (values.length < rules.least)
      throw new BlockPropertyError("rates", "Use a bar chart to compare fewer than three areas with data.")
    const pivot = midpoint ?? (quantity === "change" && Math.min(...values) < 0 && Math.max(...values) > 0 ? 0 : null)
    if ([...values, pivot ?? 0].some((value) => Math.abs(value) > fixedFacts.valueMapMagnitudeLimit))
      throw new BlockPropertyError("rates", "Use a larger reporting unit, such as millions.")
    if (pivot !== null && (pivot <= Math.min(...values) || pivot >= Math.max(...values)))
      throw new BlockPropertyError(
        "midpoint",
        "Use a midpoint between measured values or leave midpoint empty for a single scale.",
      )
    const regions = regionsOf(
      geography,
      rates.map(([code]) => code),
      "rates",
    )
    const extent = mapExtent(regions, {
      w: kit.number("{sizing.valueMap.map.w}"),
      h: kit.number(form === "regular" ? "{sizing.valueMap.map.regular.h}" : "{sizing.valueMap.map.compact.h}"),
    })
    if (extent.w < kit.number("{sizing.valueMap.map.minimum.w}"))
      throw new BlockPropertyError("rates", "Choose a wider geography or use a bar chart so the areas remain clear.")
    const byCode = new Map(rates)
    const { ramp, labels, fillOf } = bandsOf(values, pivot, suffix)
    const map = mapPlot(
      extent,
      regions.map((region) => {
        const value = byCode.get(region.code) ?? null
        return regionMark(region, value === null ? "missing" : fillOf(value), kit)
      }),
    )
    const key: LayoutFrame = {
      type: "frame",
      name: "Value key",
      props: { sizing: hug, layout: { mode: "column", gap: "{space.150}", padding: flat, align: "top-left" } },
      children: [
        kit.part(
          "header",
          { name: "Measure", text: quantity === "change" ? `Change in ${measure}` : measure, size: "smaller" },
          { sizing: { w: "hug", h: "hug" } },
        ),
        kit.part("color-scale", {
          ramp,
          direction: "down",
          ranges: labels,
          coverage: values.length < regions.length ? "missing" : "complete",
        }),
      ],
    }
    return mapFrame("Value map", { title, subtitle }, map, key, geography, source, kit)
  },
  advice: "Use shorter key text or split the map into smaller geographies.",
})
