import { type AreaPoint, BlockPropertyError, counts, filled, reference, text } from "../block-props.js"
import { fixedFacts } from "../fixed-facts.js"
import type { Child } from "../block-tree.js"
import { niceTicks } from "../nice-ticks.js"
import { subtitleMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"
import { sourceProperty } from "./source-line.js"
import { measuresChart, measuresPlot } from "./two-measures.js"

const rules = counts({ wholeFrom: 10, lossAt: 0.3, profitAt: 0.75 })

const printed = (value: number) => {
  const places = Math.abs(value) >= rules.wholeFrom ? 0 : 1
  return Number(value.toFixed(places)).toLocaleString("en-GB", { maximumFractionDigits: places })
}

export const breakeven = defineBlock({
  name: "breakeven",
  need: "prove",
  purpose: "Show the volume at which revenue overtakes total cost, and the loss and profit either side.",
  guidance:
    "Give the fixed cost, the variable cost and the price for one unit of volume, all in the up unit, and the volume the chart runs to. The block draws straight lines, so use it when price and unit cost hold across the range. Give a planned volume to show the margin of safety. For costs that step or bend with volume, use the line block; for one investment against its return, use cost benefit.",
  layout: "plot",
  minimum: { w: "{sizing.breakeven.minimum.w}", h: "{sizing.breakeven.minimum.h}" },
  props: {
    title: text("The Leeds plant breaks even at 70,000 cases, 25,000 below plan", titleMeaning),
    subtitle: text("Annual revenue and cost against volume, Leeds bottling plant, FY27 budget", subtitleMeaning),
    across: filled("Annual volume, thousand cases", "the volume measure across, with its unit"),
    up: filled("£ million a year", "the money measure up, with its unit"),
    fixedCost: reference(4.2, "cost that does not change with volume, in the up unit, a number above 0"),
    unitCost: reference(0.035, "variable cost of one unit of volume, in the up unit, a number above 0"),
    unitPrice: reference(0.095, "revenue from one unit of volume, in the up unit, above unitCost"),
    capacity: reference(120, "the volume the chart runs to, such as capacity, beyond break-even"),
    plan: reference(95, "the planned volume, drawn with its profit and margin of safety, or null for none"),
    prefix: text("£", "text before every money value, such as £"),
    suffix: text("m", "text after every money value, such as m"),
    volumeSuffix: text("k cases", "text after every volume value, such as k cases"),
    note: text("Price and unit cost held flat across volume", "assumptions behind the straight lines"),
    source: sourceProperty,
  },
  variants: [],
  build: (
    {
      fixedCost: fixedGiven,
      unitCost: unitCostGiven,
      unitPrice: unitPriceGiven,
      capacity: capacityGiven,
      title,
      subtitle,
      across,
      up,
      plan,
      prefix,
      suffix,
      volumeSuffix,
      note,
      source,
    },
    kit,
  ) => {
    const above = (field: string, value: number | null) => {
      if (value === null || value <= 0)
        throw new BlockPropertyError(field, `breakeven: give ${field} as a number above 0.`)
      return value
    }
    const fixedCost = above("fixedCost", fixedGiven)
    const unitCost = above("unitCost", unitCostGiven)
    const unitPrice = above("unitPrice", unitPriceGiven)
    const capacity = above("capacity", capacityGiven)
    if (plan !== null && plan <= 0)
      throw new BlockPropertyError("plan", "breakeven: give a plan above 0, or null for none.")
    if (unitPrice <= unitCost)
      throw new BlockPropertyError(
        "unitPrice",
        "breakeven: give a unitPrice above unitCost; otherwise revenue never overtakes total cost.",
      )
    const even = fixedCost / (unitPrice - unitCost)
    if (even >= capacity)
      throw new BlockPropertyError(
        "capacity",
        `breakeven: give a capacity beyond the break-even volume of ${printed(even)}.`,
      )
    if (plan !== null && plan > capacity)
      throw new BlockPropertyError("plan", "breakeven: give a plan at or below capacity, or null for none.")
    const cost = (volume: number) => fixedCost + unitCost * volume
    const revenue = (volume: number) => unitPrice * volume
    const money = (value: number) => `${value < 0 ? "−" : ""}${prefix}${printed(Math.abs(value))}${suffix}`
    const volume = (value: number) => `${printed(value)}${volumeSuffix}`
    const nice = niceTicks([capacity])
    const kept = nice.at.flatMap((at, i) => (at <= capacity ? [{ at, printed: nice.printed[i]! }] : []))
    const xs = { low: 0, high: capacity, at: kept.map(({ at }) => at), printed: kept.map(({ printed }) => printed) }
    const ys = niceTicks([revenue(capacity), cost(capacity)])
    const right = (value: number) => (value - xs.low) / (xs.high - xs.low)
    const down = (value: number) => (ys.high - value) / (ys.high - ys.low)
    const wedge = (from: number, to: number, top: (v: number) => number, bottom: (v: number) => number) =>
      [from, to].map((v): AreaPoint => [right(v), down(top(v)), down(bottom(v))])
    const line = (name: string, at: (v: number) => number, extra: Record<string, unknown> = {}) =>
      kit.part("line", {
        name,
        ...extra,
        points: [
          [right(0), down(at(0))],
          [right(capacity), down(at(capacity))],
        ],
      })
    const end = (name: string, words: string, value: number, emphasis: "default" | "emphasised" | "muted") =>
      kit.part(
        "value-label",
        { name, text: words, emphasis, from: "series", fit: "wrap", side: "right" },
        { plot: { x: capacity, y: value }, sizing: { w: "hug", h: "hug" } },
      )
    const inside = (name: string, words: string, x: number, y: number) =>
      kit.part(
        "label",
        { name, text: words, size: "caption", emphasis: "muted", side: "inside", fit: "hug", align: "center" },
        { plot: { x, y } },
      )
    const peak = revenue(even)
    const lossX = even * rules.lossAt
    const profitX = even + (capacity - even) * rules.profitAt
    const planMarks = (): readonly Child[] =>
      plan === null
        ? []
        : [
            kit.part(
              "reference-line",
              { name: "Plan", orientation: "vertical", emphasis: "muted" },
              { plot: { x: plan } },
            ),
            kit.part(
              "threshold-label",
              {
                name: "Plan label",
                text:
                  plan > even
                    ? `Plan ${volume(plan)}: ${money(revenue(plan) - cost(plan))} profit`
                    : `Plan ${volume(plan)}: ${money(revenue(plan) - cost(plan))}`,
              },
              { plot: { x: plan, y: "start" } },
            ),
            ...(plan > even
              ? [
                  kit.part(
                    "reference-line",
                    { name: "Profit at plan", emphasis: "emphasised", orientation: "vertical" },
                    { plot: { x: plan, y: [cost(plan), revenue(plan)] } },
                  ),
                ]
              : []),
          ]
    const margin =
      plan === null || plan <= even
        ? ""
        : `Margin of safety ${volume(plan - even)}, ${printed(((plan - even) / plan) * fixedFacts.percentPerWhole)}% of plan`
    const plot = measuresPlot(
      xs,
      ys,
      () => [
        kit.part("area", { name: "Loss", shade: "lightest", points: wedge(0, even, cost, revenue) }),
        kit.part("area", {
          name: "Profit",
          emphasis: "emphasised",
          shade: "lightest",
          points: wedge(even, capacity, revenue, cost),
        }),
        line("Fixed cost", () => fixedCost, { dash: "dash", emphasis: "muted" }),
        line("Total cost", cost, { on: "columns" }),
        line("Revenue", revenue, { emphasis: "emphasised" }),
        inside("Loss label", "Loss", lossX, (revenue(lossX) + fixedCost) * fixedFacts.half),
        inside("Profit label", "Profit", profitX, (revenue(profitX) + cost(profitX)) * fixedFacts.half),
        ...planMarks(),
        kit.part(
          "reference-line",
          { name: "Break-even drop", orientation: "vertical", emphasis: "muted" },
          { plot: { x: even, y: [ys.low, peak] } },
        ),
        kit.part("point", { name: "Break-even", emphasis: "emphasised", tone: "ink" }, { plot: { x: even, y: peak } }),
        kit.part(
          "value-label",
          {
            name: "Break-even label",
            text: `**Break-even ${volume(even)}**\n${money(peak)} revenue`,
            emphasis: "emphasised",
            side: "below",
            fit: "hug",
          },
          { plot: { x: even, y: ys.high } },
        ),
        kit.part("leader-line", {
          name: "Break-even leader",
          from: "Break-even label",
          to: "Break-even",
          fromSite: "b",
          toSite: "t",
        }),
        end("Revenue label", "Revenue", revenue(capacity), "emphasised"),
        end("Total cost label", "Total cost", cost(capacity), "default"),
        end("Fixed cost label", "Fixed cost", fixedCost, "muted"),
      ],
      kit,
    )
    return measuresChart(
      "Break-even chart",
      "{layout.region.body.w}",
      { title, subtitle, source },
      { across, up },
      plot,
      kit,
      { note: [margin, note].filter((line) => line !== "").join(" · ") },
    )
  },
  advice: "Use a shorter volume unit, or give the chart more height.",
})
