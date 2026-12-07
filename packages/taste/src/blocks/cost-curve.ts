import { BlockPropertyError, filled, focusIn, keysOf, reference, series, text, counts } from "../block-props.js"
import { type Child, type LayoutFrame, columnFrame, noPadding, plotFrame, rowFrame } from "../block-tree.js"
import { niceTicks } from "../nice-ticks.js"
import type { Kit } from "../parts/define-part.js"
import { chartFrame, countValue, digitsOf, shown, subtitleMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"
import { sourceProperty } from "./source-line.js"

const rules = counts({ fewest: 3, most: 8, pair: 2 })
const half = 1 / 2
const advice = "Combine the smallest suppliers into a group with their capacity-weighted cost."

type Supplier = {
  readonly name: string
  readonly key: string
  readonly capacity: number
  readonly cost: number
  readonly from: number
  readonly to: number
}

function suppliersOf(given: readonly (readonly [string, readonly (number | null)[]])[], focus: string) {
  if (given.length < rules.fewest || given.length > rules.most)
    throw new BlockPropertyError("suppliers", `cost-curve: give 3 to 8 suppliers. ${advice}`)
  focusIn(
    "cost-curve",
    focus,
    given.map(([name]) => name),
  )
  const keys = keysOf(given.map(([name]) => name))
  const checked = given.map(([name, values], at) => {
    const [capacity, cost] = values
    if (values.length !== rules.pair || capacity == null || cost == null || capacity <= 0 || cost < 0)
      throw new BlockPropertyError(
        "suppliers",
        `cost-curve: give ${name} a [capacity, unit cost] pair with a capacity above zero and a cost of zero or more.`,
      )
    return { name, key: keys[at]!, capacity, cost }
  })
  let running = 0
  return checked
    .toSorted((a, b) => a.cost - b.cost)
    .map((each): Supplier => {
      const from = running
      running += each.capacity
      return { ...each, from, to: running }
    })
}

function plotOf(
  suppliers: readonly Supplier[],
  demand: number,
  price: number,
  look: {
    readonly focus: string
    readonly currency: string
    readonly per: string
    readonly unit: string
    readonly demandLabel: string
  },
  kit: Kit,
) {
  const total = suppliers.at(-1)!.to
  const costs = niceTicks([price, ...suppliers.map(({ cost }) => cost)])
  const top = Math.max(costs.high, price * (1 + kit.number("{layout.region.costCurve.headroom}")))
  const digits = digitsOf(suppliers.map(({ cost }) => cost))
  const gap = total * kit.number("{layout.region.costCurve.gapShare}") * half
  const money = (value: number) => `${look.currency}${shown(value, digits, look.per)}`
  const capacityDigits = digitsOf(suppliers.map(({ capacity }) => capacity))
  const marks: readonly Child[] = suppliers.flatMap(({ name, key, capacity, cost, from, to }) => {
    const lit = name === look.focus
    return [
      ...(cost === 0
        ? []
        : [
            kit.part(
              "bar",
              {
                name: `Bar: ${key}`,
                orientation: "vertical",
                emphasis: look.focus === "" || lit ? "default" : "muted",
              },
              { plot: { x: [from + gap, to - gap], y: [0, cost] } },
            ),
          ]),
      ...(lit
        ? [
            kit.part(
              "value-label",
              { name: `Cost: ${key}`, text: `**${money(cost)}**`, side: "above" },
              { plot: { x: (from + to) * half, y: cost } },
            ),
          ]
        : []),
      kit.part(
        "label",
        {
          name: `Supplier: ${key}`,
          text: `${lit ? `**${name}**` : name}\n${shown(capacity, capacityDigits, "")}`,
          size: "caption",
          emphasis: lit ? "default" : "muted",
          align: "center",
          side: "below",
        },
        { plot: { x: [from, to], y: costs.low } },
      ),
    ]
  })
  return plotFrame(
    "Plot",
    {
      sizing: { w: "fill", h: "fill" },
      x: { kind: "linear", min: 0, max: total },
      y: { kind: "linear", min: costs.low, max: top },
      padding: noPadding,
    },
    [
      kit.part("value-axis", {
        name: "Cost axis",
        ticks: costs.at.map((at, i) => ({
          at,
          text: `${look.currency}${costs.printed[i]!}`,
          name: `Cost tick ${String(i + 1)}`,
        })),
        emphasis: "muted",
      }),
      ...marks,
      kit.part(
        "reference-line",
        { name: "Clearing price", orientation: "horizontal", emphasis: "emphasised" },
        { plot: { x: [0, demand], y: price } },
      ),
      kit.part(
        "label",
        {
          name: "Clearing price label",
          text: `**Clearing price ${money(price)}**`,
          size: "caption",
          side: "above",
        },
        { plot: { x: [0, demand * half], y: price } },
      ),
      kit.part(
        "reference-line",
        { name: "Demand", orientation: "vertical", emphasis: "emphasised" },
        { plot: { x: demand, y: [costs.low, top] } },
      ),
      kit.part(
        "value-label",
        {
          name: "Demand label",
          text: `**${look.demandLabel}: ${countValue(demand)} ${look.unit}**`,
          from: "series",
          side: "above",
        },
        { plot: { x: demand, y: top } },
      ),
      kit.part("value-axis", {
        name: "Capacity axis",
        side: "bottom",
        ticks: [],
        baseline: "default",
        baselineAt: costs.low,
        baselineName: "Baseline",
      }),
    ],
  ) satisfies LayoutFrame
}

export const costCurve = defineBlock({
  name: "cost-curve",
  need: "prove",
  purpose: "Rank supply by unit cost, each bar as wide as its capacity, against the demand that sets the price.",
  guidance:
    "Give each supplier its capacity and unit cost as [name, [capacity, cost]]; the block sorts them from cheapest to dearest, draws each bar as wide as its capacity and finds the clearing price where demand meets the curve. Use one capacity unit and one cost unit. Set focus to the supplier the title is about. Demand must not exceed the total capacity. Use 3 to 8 suppliers. A plain ranking of costs goes to the bar block; shares of a market split by segment to the mekko.",
  layout: "plot",
  minimum: { w: "{sizing.costCurve.minimum.w}", h: "{sizing.costCurve.minimum.h}" },
  props: {
    title: text("Kestrel sits in the cheapest third of supply, $71/t below the clearing price", titleMeaning),
    subtitle: text(
      "Seaborne iron ore supply by producer group, 2027 forecast, cash cost delivered to China, $ per tonne",
      subtitleMeaning,
    ),
    suppliers: series(
      [
        ["Pilbara majors", [300, 19]],
        ["Kestrel", [80, 21]],
        ["Carajás", [190, 23]],
        ["Pilbara juniors", [120, 44]],
        ["Southern Brazil", [130, 52]],
        ["Canada and Sweden", [100, 61]],
        ["West Africa", [90, 78]],
        ["China domestic", [150, 92]],
      ],
      { min: rules.fewest, max: 64 },
      "3 to 8 [supplier, [capacity, unit cost]] rows in any order, every capacity in one unit and every cost in one currency",
    ),
    demand: reference(1020, "the demand to meet, in the capacity unit, at most the total capacity"),
    demandLabel: filled("Demand 2027", "the name printed beside the demand line, such as Demand 2027"),
    focus: text("Kestrel", 'text matching the supplier the title is about, or "" to paint every bar in the accent'),
    currency: filled("$", "a currency prefix for the costs, such as $ or €"),
    per: text("/t", "text after a printed cost naming its unit, such as /t or /MWh"),
    unit: filled("Mt", "the capacity unit printed after the demand, such as Mt or GW"),
    costTitle: filled("Cash cost, $/t", "the cost scale's title with its unit"),
    capacityTitle: filled(
      "Bar width: capacity, Mt a year",
      "the line under the supplier names saying that bar width is capacity, with its unit",
    ),
    source: sourceProperty,
  },
  variants: [],
  advice,
  build: (
    { source, title, subtitle, suppliers, demand, demandLabel, focus, currency, per, unit, costTitle, capacityTitle },
    kit,
  ) => {
    const ranked = suppliersOf(suppliers, focus)
    const total = ranked.at(-1)!.to
    if (demand === null || demand <= 0 || demand > total)
      throw new BlockPropertyError(
        "demand",
        `cost-curve: give a demand above zero and at most the total capacity, ${countValue(total)}; demand beyond supply has no clearing price.`,
      )
    const price = ranked.find(({ to }) => to >= demand)!.cost
    const plot = plotOf(ranked, demand, price, { focus, currency, per, unit, demandLabel }, kit)
    const chart = columnFrame("Chart", { sizing: { w: "fill", h: "fill" }, gap: "{gap.related}" }, [
      plot,
      kit.part("label", {
        name: "Capacity scale",
        text: capacityTitle,
        size: "caption",
        emphasis: "muted",
        align: "left",
      }),
    ])
    const scales = rowFrame("Scale titles", { sizing: { w: "fill", h: "hug" }, padding: noPadding }, [
      kit.part("label", { name: "Cost scale", text: costTitle, size: "caption", emphasis: "muted" }),
    ])
    return chartFrame("Cost curve", "{layout.region.body.w}", { title, subtitle, source }, chart, kit, "", scales)
  },
})
