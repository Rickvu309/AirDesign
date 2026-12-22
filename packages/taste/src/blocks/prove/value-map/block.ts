import { advise, BlockPropertyError, choice, filled, reference, rows, text, counts } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { type LayoutFrame, columnFrame, originBox } from "../../../tree/index.js"
import { rampFill } from "../../../tree/index.js"
import { digitsOf, shown, subtitleMeaning, suffixMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceProperty } from "../../../families/charts/index.js"
import { heatScale } from "../../../families/plots/index.js"
import {
  flat,
  geography,
  hug,
  mapExtent,
  mapFrame,
  mapPlot,
  regionMark,
  regionsOf,
} from "../../../families/maps/index.js"

const rules = counts({ least: 3 })

function bandsOf(values: readonly number[], midpoint: number | null, suffix: string) {
  const digits = Math.min(fixedFacts.valueMapFractionDigits, Math.max(1, digitsOf(values), digitsOf([midpoint])))
  const { ramp, ranges, stepOf } = heatScale(values, midpoint, digits)
  const printed = (value: number) => shown(value, digits, suffix)
  const interval = ([low, high]: readonly [number, number]) =>
    low === high ? printed(low) : `${shown(low, digits, "")} to ${printed(high)}`

  if (ramp === "sequential") {
    return { ramp, printed, labels: ranges.map(interval), fillOf: (value: number) => rampFill(ramp, stepOf(value)) }
  }

  const [low, high] = ranges[0]!
  const cut = Number(((low + high) / 2).toFixed(digits))
  return {
    ramp,
    printed,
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
  evidence: ["Rates or shares by region"],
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
    source: sourceProperty,
  },
  variants: [],
  build: ({ title, subtitle, geography, quantity, measure, suffix, rates, midpoint, source }, kit, form) => {
    if (quantity === "count")
      throw new BlockPropertyError("quantity", "Map a rate, share or density. Use a bubble map for raw counts.")
    const values = rates.flatMap(([, value]) => (value === null ? [] : [value]))
    if (values.length === 0) throw new BlockPropertyError("rates", "Give at least one area a value.")
    if (values.length < rules.least)
      advise(
        "rates",
        "block-count",
        `A map shows a pattern with ${String(rules.least)} measured areas or more, and this one has ${String(values.length)}. Compare fewer in a bar chart.`,
      )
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
    const { ramp, labels, fillOf, printed } = bandsOf(values, pivot, suffix)
    const high = Math.max(...values)
    const peaks = regions.filter(({ code }) => byCode.get(code) === high)
    const peak = form === "regular" && ramp === "sequential" && peaks.length === 1 ? peaks[0] : undefined
    const peakLatitude = peak === undefined ? extent.north : (peak.bounds.south + peak.bounds.north) / 2
    const besideMap =
      geography === "uk" &&
      peak !== undefined &&
      peakLatitude < extent.south + (extent.north - extent.south) * kit.number("{sizing.valueMap.peak.southShare}") &&
      regions.every(({ bounds }) => bounds.south > peakLatitude || bounds.east <= peak.bounds.east)
    const leader = besideMap
      ? kit.part("leader-line", {
          name: "Leader: Highest value",
          from: `Region: ${peak.name} (${peak.code})`,
          to: "Highest value",
          fromSite: "r",
          toSite: "l",
        })
      : undefined
    const map = mapPlot(
      extent,
      regions.map((region) => {
        const value = byCode.get(region.code) ?? null
        return regionMark(region, value === null ? "missing" : fillOf(value), kit)
      }),
    )
    const key: LayoutFrame = columnFrame("Value key", { sizing: hug, gap: "{space.150}", padding: flat }, [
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
      ...(peak === undefined
        ? []
        : [
            columnFrame("Peak reading", { sizing: hug, padding: { ...flat, t: besideMap ? "{space.500}" : 0 } }, [
              kit.part(
                "label",
                { name: "Highest value", text: `**Highest: ${printed(high)}**\n${peak.name}`, size: "caption" },
                { box: originBox("{sizing.scale.w}", 0), sizing: { w: "fixed", h: "hug" } },
              ),
            ]),
          ]),
    ])
    return mapFrame("Value map", { title, subtitle }, map, key, geography, source, kit, {
      ...(leader === undefined ? {} : { leader }),
      rightInset: geography === "uk" && form === "regular" ? "{space.2000}" : 0,
    })
  },
  advice: "Use shorter key text or split the map into smaller geographies.",
})
