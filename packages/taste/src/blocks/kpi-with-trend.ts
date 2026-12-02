import {
  BlockPropertyError,
  choice,
  type Emphasis,
  focusIn,
  names,
  reference,
  type Series,
  series,
  text,
  keysOf,
  counts,
} from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { chartHeader, digitsOf, shown, subtitleMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ figures: 4, points: 3, run: 3 })
const none = { t: 0, r: 0, b: 0, l: 0 } as const
const way = (from: number, to: number) => Math.sign(to - from)
const halfTheSpread = (net: number, spread: number) => Math.abs(net) * 2 >= spread

type Known = { readonly value: number; readonly at: number }

function knownIn(values: readonly (number | null)[]): readonly Known[] {
  return values.flatMap((value, at) => (value === null ? [] : [{ value, at }]))
}

function runOf(known: readonly Known[], periods: readonly string[]): string {
  const top = known.length - 1
  const since = (at: number) => `since ${periods[known[at]!.at]!}`
  const direction = way(known[top - 1]!.value, known[top]!.value)
  let from = top - 1
  while (from > 0 && way(known[from - 1]!.value, known[from]!.value) === direction) from -= 1
  const spread = Math.max(...known.map(({ value }) => value)) - Math.min(...known.map(({ value }) => value))
  const net = known[top]!.value - known[0]!.value
  if (direction !== 0 && top - from + 1 >= rules.run) return `Steady ${direction > 0 ? "rise" : "fall"} ${since(from)}`
  if (halfTheSpread(net, spread)) return `Net ${net > 0 ? "rise" : "fall"} ${since(0)}`
  return `No significant change ${since(0)}`
}

function spanRow(key: string, periods: readonly string[], kit: Kit): LayoutFrame {
  return {
    type: "frame",
    name: `Span: ${key}`,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: "{space.150}", padding: none, align: "top-left" },
    },
    children: [
      kit.part("label", { name: `First: ${key}`, text: periods[0]!, size: "caption", emphasis: "muted" }),
      kit.part("label", {
        name: `Last: ${key}`,
        text: periods.at(-1)!,
        size: "caption",
        emphasis: "muted",
        align: "right",
      }),
    ],
  }
}

export const kpiWithTrend = defineBlock({
  name: "kpi-with-trend",
  need: "prove",
  purpose: "Show a level with its history.",
  guidance:
    "Give one measure and up to four figures, so every figure shares one scale; eight to sixteen periods read best. The target is drawn on every trend and each figure is compared against it; with no target a figure is compared with its first period. Set better to down when a lower value is better. One figure with no history goes to the kpi block.",
  layout: "plot",
  minimum: { w: "{sizing.kpiWithTrend.minimum.w}" },
  props: {
    title: text("Only North America delivers on target; Asia-Pacific is closing its gap, Europe is not", titleMeaning),
    subtitle: text("Orders delivered on the promised day, by region, Q1 2023 to Q2 2025, %", subtitleMeaning),
    periods: names(
      ["Q1 2023", "Q2 2023", "Q3 2023", "Q4 2023", "Q1 2024", "Q2 2024", "Q3 2024", "Q4 2024", "Q1 2025", "Q2 2025"],
      { min: 3, max: 48 },
      "different periods, oldest first; with fewer the trend is a two-point comparison: use the kpi block, or the share box for a share of a whole",
    ),
    series: series(
      [
        ["North America", [88.4, 89.1, 90.2, 91.0, 92.3, 93.1, 94.0, 94.6, 95.2, 96.1]],
        ["Europe", [90.2, 90.0, 90.6, 90.1, 90.4, 89.8, 90.3, 90.1, 90.5, 90.2]],
        ["Asia-Pacific", [84.1, 85.0, 86.3, 85.8, 87.2, 88.0, 88.9, 89.4, 90.2, 91.0]],
      ],
      { min: 1, max: 8 },
    ),
    target: reference(95, "a number every figure is measured against, or null for none"),
    targetName: text("target", "what the target line marks, such as target or industry benchmark"),
    suffix: text("%", "text after every value, such as %"),
    changeSuffix: text(" pts", "text after the size of a change, such as pts"),
    better: choice(["up", "down"], "up"),
    focus: text("", 'text matching the figure the title is about, or "" to paint every figure the same'),
  },
  variants: [],
  build: (
    { title, subtitle, periods, series: given, target, targetName, suffix, changeSuffix, better, focus },
    kit,
  ) => {
    if (given.some(([, values]) => values.length !== periods.length))
      throw new BlockPropertyError(
        "series",
        `kpi-with-trend: give each series one value per period, ${String(periods.length)} values`,
      )
    if (given.length > rules.figures)
      throw new BlockPropertyError(
        "series",
        "kpi-with-trend: show at most four figures on one scale; give the four that matter and put the rest on another slide",
      )
    if (given.some(([, values]) => knownIn(values).length < rules.points))
      throw new BlockPropertyError(
        "series",
        "kpi-with-trend: give each series at least three values; two are a two-point comparison for the kpi block, and a share of a whole with no history goes to the share box",
      )
    focusIn(
      "kpi-with-trend",
      focus,
      given.map(([name]) => name),
    )
    const values = given.flatMap(([, each]) => each.flatMap((value) => (value === null ? [] : [value])))
    const digits = digitsOf(values)
    const levels = [...values, ...(target === null ? [] : [target])]
    const reach = Math.max(...levels) - Math.min(...levels)
    const room = (reach > 0 ? reach : 1) * kit.number("{layout.region.kpiWithTrend.headroomShare}")
    const high = Math.max(...levels) + room
    const low = Math.min(...levels) - room
    const down = (value: number) => (high - value) / (high - low)
    const last = periods.length - 1
    const marked = target === null ? "" : `${shown(target, digitsOf([target]), suffix)} ${targetName}`

    const keys = keysOf(given.map(([name]) => name))
    const figureOf = ([name, raw]: Series, order: number): Child => {
      const key = keys[order]!
      const known = knownIn(raw)
      const latest = known.at(-1)!
      const waiting = latest.at < last
      const base = target ?? known[0]!.value
      const gap = latest.value - base
      const moved = way(base, latest.value)
      const lit: Emphasis = name === focus ? "emphasised" : "default"
      const against = target === null ? `vs ${periods[known[0]!.at]!}` : `vs ${marked}`
      const run = runOf(known, periods)
      return kit.part(
        "rule",
        { name: `Figure: ${key}` },
        {
          sizing: { w: "fill", h: "hug" },
          layout: { mode: "column", gap: "{space.100}", padding: { ...none, t: "{inset.card}" }, align: "top-left" },
          children: [
            kit.part("label", { name: `Name: ${key}`, text: name, size: "small" }),
            kit.part("big-number", {
              name: `Number: ${key}`,
              text: shown(latest.value, digits, suffix),
              emphasis: lit,
            }),
            {
              type: "frame",
              name: `Change: ${key}`,
              props: {
                sizing: { w: "fill", h: "hug" },
                layout: { mode: "row", gap: "{space.150}", padding: none, align: "top-left" },
              },
              children: [
                kit.part("delta", {
                  name: `Delta: ${key}`,
                  value: shown(Math.abs(gap), digits, changeSuffix),
                  direction: moved > 0 ? "up" : moved < 0 ? "down" : "flat",
                  better,
                  mark: target === null ? "arrow" : "sign",
                  size: "small",
                }),
                kit.part("label", {
                  name: `Against: ${key}`,
                  text: against,
                  size: "small",
                  emphasis: "muted",
                }),
              ],
            },
            kit.part("sparkline", {
              name: `Trend: ${key}`,
              emphasis: lit,
              points: raw.map((value, at) => (value === null ? null : [at / last, down(value)])),
              reference: target === null ? null : down(target),
            }),
            spanRow(key, periods, kit),
            kit.part("label", {
              name: `Run: ${key}`,
              text: waiting ? `${run}; ${periods[last]!} not yet available, shown as at ${periods[latest.at]!}` : run,
              size: "caption",
            }),
          ],
        },
      )
    }

    return {
      type: "frame",
      name: "KPI with trend",
      props: {
        box: {
          x: "{layout.margin.side}",
          y: "{layout.region.body.y}",
          w: "{layout.region.body.w}",
          h: 0,
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: none, align: "top-left" },
      },
      children: [
        chartHeader({ title, subtitle }, kit),
        {
          type: "frame",
          name: "Figures",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "row", gap: "{gap.section}", padding: none, align: "top-left" },
          },
          children: given.map(figureOf),
        },
      ],
    }
  },
})
