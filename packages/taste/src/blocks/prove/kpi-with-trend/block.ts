import {
  advise,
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
} from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, noPadding, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { chartHeader, digitsOf, shown, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({
  figures: 4,
  figuresListed: 12,
  leastPoints: 2,
  points: 3,
  periods: 48,
  periodsListed: 96,
  run: 3,
})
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
  if (net !== 0 && halfTheSpread(net, spread)) return `Net ${net > 0 ? "rise" : "fall"} ${since(0)}`
  return `No significant change ${since(0)}`
}

function spanRow(key: string, periods: readonly string[], kit: Kit): LayoutFrame {
  return rowFrame(`Span: ${key}`, { sizing: { w: "fill", h: "hug" }, gap: "{space.150}" }, [
    kit.part("label", { name: `First: ${key}`, text: periods[0]!, size: "caption", emphasis: "muted" }),
    kit.part("label", {
      name: `Last: ${key}`,
      text: periods.at(-1)!,
      size: "caption",
      emphasis: "muted",
      align: "right",
    }),
  ])
}

export const kpiWithTrend = defineBlock({
  name: "kpi-with-trend",
  evidence: ["A latest value and earlier readings", "One or more measures across many periods"],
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
      { min: rules.leastPoints, max: rules.periodsListed },
      "different periods, oldest first; two make a two-point comparison: use the kpi block, or the share box for a share of a whole",
    ),
    series: series(
      [
        ["North America", [88.4, 89.1, 90.2, 91.0, 92.3, 93.1, 94.0, 94.6, 95.2, 96.1]],
        ["Europe", [90.2, 90.0, 90.6, 90.1, 90.4, 89.8, 90.3, 90.1, 90.5, 90.2]],
        ["Asia-Pacific", [84.1, 85.0, 86.3, 85.8, 87.2, 88.0, 88.9, 89.4, 90.2, 91.0]],
      ],
      { min: 1, max: rules.figuresListed },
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
      advise(
        "series",
        "block-count",
        `${String(given.length)} figures are more than the ${String(rules.figures)} that read well on one scale. Give the ${String(rules.figures)} that matter and put the rest on another slide.`,
      )
    if (periods.length > rules.periods)
      advise(
        "periods",
        "block-count",
        `${String(periods.length)} periods are more than the ${String(rules.periods)} a small trend reads well with. Keep the recent ones, or group them into longer periods.`,
      )
    if (given.some(([, values]) => knownIn(values).length < rules.leastPoints))
      throw new BlockPropertyError(
        "series",
        "kpi-with-trend: give each series at least two values, since one point draws no trend. One figure with no history goes to the kpi block, and a share of a whole to the share box",
      )
    const short = given.find(([, values]) => knownIn(values).length < rules.points)
    if (short !== undefined)
      advise(
        "series",
        "block-count",
        `${JSON.stringify(short[0])} has 2 values, and a trend reads best with ${String(rules.points)} or more. Add earlier periods, or give a two-point comparison to the kpi block.`,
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
          layout: {
            mode: "column",
            gap: "{space.100}",
            padding: { ...noPadding, t: "{inset.card}" },
            align: "top-left",
          },
          children: [
            kit.part("label", { name: `Name: ${key}`, text: name, size: "small" }),
            kit.part("big-number", {
              name: `Number: ${key}`,
              text: shown(latest.value, digits, suffix),
              emphasis: lit,
            }),
            rowFrame(`Change: ${key}`, { sizing: { w: "fill", h: "hug" }, gap: "{space.150}" }, [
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
            ]),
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

    return columnFrame(
      "KPI with trend",
      {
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
        gap: "{gap.group}",
      },
      [
        chartHeader({ title, subtitle }, kit),
        rowFrame("Figures", { sizing: { w: "fill", h: "hug" }, gap: "{gap.section}" }, given.map(figureOf)),
      ],
    )
  },
})
