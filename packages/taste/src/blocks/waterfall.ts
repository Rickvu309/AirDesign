import { BlockPropertyError, row, rows, text, keysOf } from "../block-props.js"
import { niceTicks } from "../nice-ticks.js"
import { chartFrame, zeroAxis, digitsOf, shown, signed, subtitleMeaning, suffixMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"
import { sourceProperty } from "./source-line.js"
import { plotFrame } from "../block-tree.js"

const half = 1 / 2

type Step = {
  readonly name: string
  readonly from: number
  readonly to: number
  readonly value: number
  readonly tone: "positive" | "negative" | "total"
}

function breakAt(stepLevels: readonly number[], lowest: number, share: number, room: number): number | undefined {
  if (lowest < 0 || stepLevels.length === 0) return undefined
  const least = Math.min(...stepLevels)
  const most = Math.max(...stepLevels)
  if (least <= 0 || most - least >= most * share) return undefined
  const under = least - (most - least) * room
  if (under <= 0) return undefined
  return niceTicks([under, most], false).low
}

export const waterfall = defineBlock({
  name: "waterfall",
  need: "prove",
  purpose: "Bridge two totals.",
  guidance:
    "Order the steps by calculation or time and combine small ones as Other. The end total is the start plus every step. Keep step names short.",
  layout: "plot",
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
    end: text("Sep 26", "the ending total's name; its value is the start plus every step"),
    suffix: text("", suffixMeaning),
    source: sourceProperty,
  },
  variants: [],
  build: ({ source, title, subtitle, start, steps, end, suffix }, kit) => {
    if (steps.some(([, value]) => value === null))
      throw new BlockPropertyError("steps", "waterfall: give every step a number")
    const names = [start[0], ...steps.map(([name]) => name), end]
    if (new Set(names).size !== names.length)
      throw new BlockPropertyError("steps", "waterfall: give the start, every step and the end different names")
    let level = start[1]
    const bars: readonly Step[] = [
      { name: start[0], from: 0, to: level, value: level, tone: "total" },
      ...steps.map(([name, value]): Step => {
        const from = level
        level += value!
        return { name, from, to: level, value: value!, tone: value! < 0 ? "negative" : "positive" }
      }),
      { name: end, from: 0, to: level, value: level, tone: "total" },
    ]
    const keys = keysOf(names)
    const levels = bars.flatMap(({ from, to }) => [from, to])
    const lowest = Math.min(0, ...levels)
    const high = Math.max(0, ...levels)
    const base = breakAt(
      bars.slice(1, -1).flatMap(({ from, to }) => [from, to]),
      lowest,
      kit.number("{layout.region.waterfall.breakShare}"),
      kit.number("{layout.region.waterfall.breakRoom}"),
    )
    const low =
      base ?? lowest - (lowest < 0 ? (high - lowest) * kit.number("{layout.region.waterfall.roomBelowZero}") : 0)
    const floor = base ?? 0
    const digits = digitsOf([start[1], ...steps.map(([, value]) => value)])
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
          ...bars.flatMap(({ name, from: start, to, value, tone }, i) => {
            const key = keys[i]!
            const total = tone === "total"
            const from = total ? floor : start
            const falls = to < from
            return [
              ...(from === to
                ? []
                : [
                    kit.part(
                      "bar",
                      { name: `Bar: ${key}`, orientation: "vertical", tone },
                      { plot: { x: i, y: [from, to] } },
                    ),
                  ]),
              ...(total && base !== undefined
                ? [
                    kit.part(
                      "axis-break",
                      { name: `Axis break: ${key}`, orientation: "horizontal" },
                      {
                        plot: {
                          x: i,
                          y: base + (to - base) * kit.number("{layout.region.waterfall.breakMark}"),
                          align: "center-center",
                        },
                      },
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
                { plot: { x: i, y: falls ? to : Math.max(from, to) } },
              ),
              kit.part(
                "label",
                { name: `Name: ${key}`, text: name, emphasis: "muted", size: "caption", side: "below" },
                { plot: { x: [i - half, i + half], y: low } },
              ),
            ]
          }),
          base === undefined
            ? zeroAxis(kit, "horizontal")
            : kit.part("value-axis", {
                name: "Base axis",
                ticks: [],
                side: "bottom",
                baseline: "default",
                baselineAt: base,
                baselineName: "Base line",
                baselineAlign: "after",
              }),
        ],
      ),
      kit,
    )
  },
})
