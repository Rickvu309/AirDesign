import {
  BlockPropertyError,
  counts,
  fixedFacts,
  names,
  niceTickStep,
  row,
  rows,
  text,
  keysOf,
  quote,
} from "../../../tree/index.js"
import {
  changeBracket,
  changeMeaning,
  chartFrame,
  digitsOf,
  shown,
  signed,
  subtitleMeaning,
  suffixMeaning,
  titleMeaning,
} from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceProperty } from "../../../families/charts/index.js"
import { plotFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"

const half = 1 / 2
const rules = counts({ subtotals: 24 })

type Step = {
  readonly name: string
  readonly from: number
  readonly to: number
  readonly value: number
  readonly tone: "positive" | "negative" | "total"
}

const baseline = (kit: Kit, at: number) =>
  kit.part("value-axis", {
    name: "Zero axis",
    ticks: [],
    side: "bottom",
    baseline: "default",
    baselineAt: at,
    baselineName: "Zero line",
    baselineAlign: "after",
  })

function brokenBase(bars: readonly Step[], kit: Kit): number {
  const floats = bars.filter(({ tone }) => tone !== "total")
  if (floats.length === 0) return 0
  const levels = bars.flatMap(({ from, to }) => [from, to])
  const top = Math.max(...levels)
  const low = Math.min(...floats.flatMap(({ from, to }) => [from, to]))
  if (low <= 0 || top <= 0 || Math.min(...levels.filter((level) => level !== 0)) < 0) return 0
  if ((top - low) / top >= kit.number("{layout.region.waterfall.breakShare}")) return 0
  const span = top - low
  const step = niceTickStep(span)
  const base = Math.floor((low - span * kit.number("{layout.region.waterfall.breakRoom}")) / step) * step
  return base > 0 ? base : 0
}

export const waterfall = defineBlock({
  name: "waterfall",
  evidence: ["Two totals and the changes between them"],
  purpose: "Bridge two totals.",
  guidance:
    "Order the steps by calculation or time and combine small ones as Other. The end total is the start plus every step. To show a subtotal between steps, add it as a step whose value is the running total there and name it in `subtotals`. Keep step names short. When the steps are small next to the totals, the axis breaks so each step reads.",
  layout: "plot",
  labelsApart: true,
  minimum: { w: "{sizing.waterfall.minimum.w}", h: "{sizing.waterfall.minimum.h}" },
  props: {
    title: text("Cash fell to $52M by September on outflows in May and July", titleMeaning),
    subtitle: text("Group cash, December 2025 to September 2026, net flow by month, $M", subtitleMeaning),
    start: row(["Dec 25", 86]),
    steps: rows([
      ["Jan", -12],
      ["Feb", 8],
      ["Mar", 15],
      ["Apr", -6],
      ["May", -18],
      ["Jun", 4],
      ["Jul", -22],
      ["Aug", -9],
      ["Sep", 6],
    ]),
    subtotals: names(
      [],
      { min: 0, max: rules.subtotals },
      "step names drawn as subtotals, each step's value the running total there",
    ),
    end: text("Sep 26", "the ending total's name; its value is the start plus every step"),
    change: text("", changeMeaning),
    suffix: text("", suffixMeaning),
    source: sourceProperty,
  },
  variants: [],
  build: ({ source, title, subtitle, start, steps, subtotals, end, change, suffix }, kit) => {
    if (steps.some(([, value]) => value === null))
      throw new BlockPropertyError("steps", "waterfall: give every step a number")
    const names = [start[0], ...steps.map(([name]) => name), end]
    if (new Set(names).size !== names.length)
      throw new BlockPropertyError("steps", "waterfall: give the start, every step and the end different names")
    if (subtotals.some((name) => !steps.some(([step]) => step === name)))
      throw new BlockPropertyError("subtotals", "waterfall: each subtotal must name a step")
    const digits = digitsOf([start[1], ...steps.map(([, value]) => value)])
    const unit = fixedFacts.decimalBase ** -digits
    let level = start[1]
    const bars: readonly Step[] = [
      { name: start[0], from: 0, to: level, value: level, tone: "total" },
      ...steps.map(([name, value]): Step => {
        const from = level
        if (subtotals.includes(name)) {
          if (Math.abs(value! - level) > unit + Number.EPSILON * Math.abs(level))
            throw new BlockPropertyError(
              "steps",
              `waterfall: the subtotal ${quote(name)} is ${shown(value!, digits, "")} but the steps before it add up to ${shown(level, digits, "")}`,
            )
          level = value!
          return { name, from: 0, to: level, value: level, tone: "total" }
        }
        level += value!
        return { name, from, to: level, value: value!, tone: value! < 0 ? "negative" : "positive" }
      }),
      { name: end, from: 0, to: level, value: level, tone: "total" },
    ]
    const keys = keysOf(names)
    const base = brokenBase(bars, kit)
    const floor = (value: number) => (value === 0 ? base : value)
    const levels = bars.flatMap(({ from, to }) => [floor(from), to])
    const lowest = Math.min(base, ...levels)
    const high = Math.max(base, ...levels)
    const low = lowest - (lowest < 0 ? (high - lowest) * kit.number("{layout.region.waterfall.roomBelowZero}") : 0)
    const lowestFloat = Math.min(...bars.flatMap(({ from, to, tone }) => (tone === "total" ? [] : [from, to])))
    const breakAt = base + (lowestFloat - base) * half
    return chartFrame(
      "Waterfall chart",
      "{layout.region.body.w}",
      { title, subtitle, source },
      plotFrame(
        "Plot",
        {
          sizing: { w: "fill", h: "fill" },
          x: { kind: "band", count: bars.length, share: "{chart.barShare}", max: "{chart.columnMax}" },
          y: { kind: "linear", min: low, max: high > low ? high : low + 1 },
        },
        [
          ...bars
            .slice(1)
            .map((_, i) =>
              kit.part(
                "step-line",
                { name: `Step line: ${keys[i]!} to ${keys[i + 1]!}` },
                { plot: { x: [i, i + 1], y: bars[i]!.to, align: "center-center", between: "marks" } },
              ),
            ),
          ...bars.flatMap(({ name, from, to, value, tone }, i) => {
            const key = keys[i]!
            const total = tone === "total"
            const falls = to < from
            return [
              ...(from === to
                ? []
                : [
                    kit.part(
                      "bar",
                      { name: `Bar: ${key}`, orientation: "vertical", tone },
                      { plot: { x: i, y: [floor(from), to] } },
                    ),
                  ]),
              ...(total && base > 0
                ? [
                    kit.part(
                      "axis-break",
                      { name: `Axis break: ${key}`, orientation: "horizontal" },
                      { plot: { x: i, y: breakAt, align: "center-center" }, sizing: { w: "fill", h: "fixed" } },
                    ),
                  ]
                : []),
              kit.part(
                "value-label",
                {
                  name: `Value: ${key}`,
                  text: total ? shown(value, digits, suffix) : signed(value, digits, suffix),
                  emphasis: total ? "emphasised" : "default",
                  side: falls ? "below" : "above",
                },
                { plot: { x: i, y: falls ? to : Math.max(floor(from), to) } },
              ),
              kit.part(
                "label",
                { name: `Name: ${key}`, text: name, emphasis: "muted", size: "caption", side: "below" },
                { plot: { x: [i - half, i + half], y: low } },
              ),
            ]
          }),
          baseline(kit, base),
          ...changeBracket(
            kit,
            { block: "waterfall", words: change, from: start[1], to: level, suffix },
            bars.length - 1,
            high,
          ),
        ],
      ),
      kit,
    )
  },
})
