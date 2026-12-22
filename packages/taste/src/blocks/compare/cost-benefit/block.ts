import {
  advise,
  BlockPropertyError,
  filled,
  gridMost,
  type Item,
  items,
  keysOf,
  list,
  text,
  counts,
} from "../../../tree/index.js"
import { type Child, columnFrame, gridFrame, noPadding, originBox, plotFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ mostLines: 5, listed: 10, drawn: 11 })
const operatorTrack = { fr: "{layout.region.costBenefit.operatorShare}" } as const
const money = /^([^\d−-]*)(\d[\d,]*(?![\d,])(?:\.(\d+))?)(\D*)$/u
const between = /(?<!\s)\s+(?:to|–)\s+/u
const minus = "−"
const quoted = (said: string) => JSON.stringify(said)

type Line = Item<"name" | "amount" | "range">
type Unit = { readonly before: string; readonly after: string; readonly places: number }
type Slot = {
  readonly key: string
  readonly name: string
  readonly value: number
  readonly said: string
  readonly range: string
  readonly tone: "positive" | "negative" | "total"
}

const barTone = { positive: "positive", negative: "total", total: "pair" } as const

function amountOf(said: string): { readonly value: number; readonly unit: Unit } | undefined {
  const found = money.exec(said.trim())
  if (found === null) return undefined
  const [, before = "", digits = "", places = "", after = ""] = found
  return {
    value: Number(digits.replaceAll(",", "")),
    unit: { before: before.trim(), after: after.trim(), places: places.length },
  }
}

const sameUnit = (one: Unit, other: Unit) => one.before === other.before && one.after === other.after

function written(value: number, unit: Unit): string {
  const digits = Math.abs(value).toFixed(unit.places)
  return `${value < 0 ? minus : ""}${unit.before}${digits}${unit.after}`
}

function rangeOf(line: Line, unit: Unit): readonly [number, number] | undefined {
  const ends = line.range.trim().split(between).map(amountOf)
  if (ends.length !== 2 || ends.some((end) => end === undefined || !sameUnit(end.unit, unit))) return undefined
  return [ends[0]!.value, ends[1]!.value]
}

function plotted(kit: Kit, { key, value, said, tone }: Slot, left: number): readonly Child[] {
  return [
    ...(value === 0
      ? []
      : [
          kit.part(
            "bar",
            { name: `Bar: ${key}`, orientation: "vertical", tone: barTone[tone] },
            { plot: { x: [left, left + 1], y: [0, value] } },
          ),
        ]),
    kit.part(
      "value-label",
      {
        name: `Value: ${key}`,
        text: said,
        side: value < 0 ? "below" : "above",
        emphasis: tone === "total" ? "emphasised" : "default",
      },
      { plot: { x: left + 1 / 2, y: value } },
    ),
  ]
}

function nameFrame(kit: Kit, { key, name, range, tone }: Slot, at: number): Child {
  return columnFrame(
    `Name: ${key}`,
    {
      cell: { row: 1, col: at * 2 },
      sizing: { w: "fill", h: "hug" },
      gap: "{space.050}",
      padding: { ...noPadding, t: "{space.150}" },
      align: "top-center",
    },
    [
      kit.part("label", {
        name: "Name",
        text: name,
        size: "small",
        align: "center",
        weight: tone === "total" ? "bold" : "regular",
      }),
      ...(range === ""
        ? []
        : [kit.part("label", { name: "Range", text: range, size: "caption", align: "center", emphasis: "muted" })]),
    ],
  )
}

export const costBenefit = defineBlock({
  name: "cost-benefit",
  evidence: ["A funding request, costs or expected returns", "Costs, returns or outcomes under different assumptions"],
  purpose: "Show what an investment costs, what it returns and the net.",
  guidance:
    'Use title to state the takeaway. Give the benefits and the costs, each with its amount in one unit, such as £12.4m, and its range as "£10.1m to £14.6m" when the figures are estimates. The block draws every amount on one scale from one zero line, works out the net and sets it apart. State the period, price year and discount rate in basis, and name anything that matters but was not put in money in unvalued: it is written, never drawn as zero. Up to five money lines; sum the small ones into Other costs or Other benefits. Many steps from a start to an end go to the waterfall; several options with costs and benefits to the options table.',
  layout: "plot",
  minimum: { w: "{sizing.costBenefit.minimum.w}" },
  props: {
    title: text("", "the takeaway from the estimate, or empty when the slide already has a title"),
    benefits: items(["name", "amount", "range"], [{ name: "Benefits", amount: "£12.4m", range: "£10.1m to £14.6m" }], {
      min: 1,
      max: rules.listed,
      best: "1 to 4",
    }),
    costs: items(
      ["name", "amount", "range"],
      [
        { name: "Build and rollout", amount: "£5.9m", range: "£5.4m to £6.8m" },
        { name: "Running costs", amount: "£2.4m", range: "£2.2m to £2.6m" },
      ],
      { min: 1, max: rules.listed, best: "1 to 4" },
    ),
    basis: filled(
      "Present value over ten years, in 2025 prices, discounted at 3.5% a year. Central estimates, with low and high cases beneath.",
      "the period, price year, discount rate and whether the figures are estimates",
    ),
    unvalued: list(
      filled(""),
      ["Staff wellbeing"],
      gridMost.rows,
      "benefits or costs that matter but were not put in money",
    ),
  },
  variants: [],
  build: ({ title, benefits, costs, basis, unvalued }, kit) => {
    const lines = [...benefits, ...costs]
    if (lines.length > rules.drawn)
      throw new BlockPropertyError(
        "costs",
        `cost-benefit: ${String(lines.length)} money lines are more than the ${String(rules.drawn)} the equation has columns for. Sum the small ones into Other costs or Other benefits.`,
      )
    if (lines.length > rules.mostLines)
      advise(
        benefits.length > costs.length ? "benefits" : "costs",
        "block-count",
        `${String(lines.length)} money lines are more than the ${String(rules.mostLines)} the equation reads well with. Sum the small ones into Other costs or Other benefits.`,
      )
    if (unvalued.length > rules.mostLines)
      advise(
        "unvalued",
        "block-count",
        `${String(unvalued.length)} unvalued items are more than the ${String(rules.mostLines)} the note reads well with. Name the ones that matter to the decision.`,
      )
    const read = lines.map((line) => {
      const amount = amountOf(line.amount)
      if (amount === undefined)
        throw new BlockPropertyError(
          benefits.includes(line) ? "benefits" : "costs",
          `cost-benefit: ${quoted(line.name)} has the amount ${quoted(line.amount)}. Write an amount at or above zero in one unit, such as £12.4m.`,
        )
      return amount
    })
    const unit = read[0]!.unit
    const odd = read.findIndex((amount) => !sameUnit(amount.unit, unit))
    if (odd >= 0)
      throw new BlockPropertyError(
        "costs",
        `cost-benefit: ${quoted(lines[odd]!.amount)} is not in the unit of ${quoted(lines[0]!.amount)}. Put every amount in one unit and on one basis.`,
      )
    const places = Math.max(...read.map((amount) => amount.unit.places))
    const shown = { ...unit, places }
    const gain = read.slice(0, benefits.length).reduce((sum, { value }) => sum + value, 0)
    const loss = read.slice(benefits.length).reduce((sum, { value }) => sum + value, 0)
    const net = gain - loss
    const ranges = lines.map((line) => rangeOf(line, unit))
    const netRange = ranges.every((range) => range !== undefined)
      ? (() => {
          const low =
            ranges.slice(0, benefits.length).reduce((sum, range) => sum + range![0], 0) -
            ranges.slice(benefits.length).reduce((sum, range) => sum + range![1], 0)
          const high =
            ranges.slice(0, benefits.length).reduce((sum, range) => sum + range![1], 0) -
            ranges.slice(benefits.length).reduce((sum, range) => sum + range![0], 0)
          return `${written(low, shown)} to ${written(high, shown)}`
        })()
      : ""
    const benefitKeys = keysOf(
      benefits.map(({ name }) => name),
      (at) => `Benefit ${String(at + 1)}`,
      ["Net"],
    )
    const costKeys = keysOf(
      costs.map(({ name }) => name),
      (at) => `Cost ${String(at + 1)}`,
      ["Net", ...benefitKeys],
    )
    const slots: readonly Slot[] = [
      ...benefits.map((line, at) => ({
        key: benefitKeys[at]!,
        name: line.name,
        value: read[at]!.value,
        said: line.amount.trim(),
        range: line.range.trim(),
        tone: "positive" as const,
      })),
      ...costs.map((line, at) => ({
        key: costKeys[at]!,
        name: line.name,
        value: read[benefits.length + at]!.value,
        said: line.amount.trim(),
        range: line.range.trim(),
        tone: "negative" as const,
      })),
      {
        key: "Net",
        name: net < 0 ? "Net cost" : "Net benefit",
        value: net,
        said: written(net, shown),
        range: netRange,
        tone: "total",
      },
    ]
    const signs = slots
      .slice(1)
      .map((_, at) => (at + 1 === slots.length - 1 ? "=" : at + 1 >= benefits.length ? minus : "+"))
    const scale = { min: Math.min(0, net), max: Math.max(0, ...slots.map(({ value }) => value)) }
    const operatorShare = kit.number(operatorTrack.fr)
    const pitch = 1 + operatorShare
    const columns = slots.flatMap((_, at) => (at === 0 ? [{ fr: 1 }] : [operatorTrack, { fr: 1 }]))
    return columnFrame(
      "Cost benefit",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}" },
      [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title })]),
        gridFrame("Equation", { sizing: { w: "fill", h: "hug" }, columns, rows: ["hug", "hug"] }, [
          plotFrame(
            "Plot",
            {
              cell: { row: 0, col: 0, colSpan: columns.length },
              box: originBox(0, "{layout.region.equation.h}"),
              sizing: { w: "fill", h: "fixed" },
              x: { kind: "linear", min: 0, max: slots.length * pitch - operatorShare },
              y: { kind: "linear", min: scale.min, max: scale.max },
            },
            [
              ...slots.flatMap((slot, at) => plotted(kit, slot, at * pitch)),
              ...signs.map((sign, at) =>
                kit.part(
                  "operator",
                  { name: `Operator ${String(at + 1)}`, sign },
                  { plot: { x: at * pitch + 1 + operatorShare / 2, y: 0, align: "bottom-center" } },
                ),
              ),
              kit.part(
                "reference-line",
                { name: "Zero line", orientation: "horizontal" },
                { plot: { y: 0, align: "top-center" } },
              ),
            ],
          ),
          ...slots.map((slot, at) => nameFrame(kit, slot, at)),
        ]),
        kit.part("note", { name: "Basis", text: basis, size: "small", emphasis: "muted" }),
        ...(unvalued.length === 0
          ? []
          : [
              kit.part("note", {
                name: "Unvalued",
                text: `Not valued in money: ${unvalued.join(", ")}`,
                size: "small",
                emphasis: "muted",
              }),
            ]),
      ],
    )
  },
  advice: "Sum the small lines into Other costs or Other benefits and keep the detail in a backup table.",
})
