import { advise, BlockPropertyError, filled, keysOf, reference, series, text, counts } from "../../../tree/index.js"
import type { Child } from "../../../tree/index.js"
import { digitsOf, shown, subtitleMeaning, suffixMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { plainAccentIn } from "../../../families/labels/index.js"
import {
  endpoint,
  intervalFrame,
  intervalRow,
  intervalTicks,
  intervalValuePlot,
  unavailable,
} from "../../../families/plots/index.js"
import { sourceProperty } from "../../../families/charts/index.js"

const rules = counts({ fewest: 2, most: 6, listed: 64, fields: 4 })
const half = 1 / 2
const advice =
  "Keep the assumptions that drive the outcome and move extra assumptions to a table. Use scenario comparison when several inputs change together."
const tests = [
  { end: "Decrease", words: "Lower input", tone: "accent", offset: -1 },
  { end: "Increase", words: "Higher input", tone: "pair", offset: 1 },
] as const

function swing(row: { readonly outcomes: readonly number[] }) {
  return row.outcomes.length === tests.length ? Math.abs(row.outcomes[1]! - row.outcomes[0]!) : -Infinity
}

export const tornado = defineBlock({
  name: "tornado",
  evidence: ["Costs, returns or outcomes under different assumptions"],
  purpose: "Show which inputs an outcome is most sensitive to when they change one at a time.",
  guidance:
    "Supply one base outcome and two tests per input, holding all other inputs at base. End labels are the tested input values, while bar edges locate the resulting outcomes on the shared axis. Use one outcome unit. Normalize tested inputs to percent of base if their units differ. Use scenario comparison when several inputs change together.",
  layout: "plot",
  minimum: { w: "{sizing.tornado.minimum.w}", h: "{sizing.tornado.minimum.h}" },
  props: {
    title: text("Passenger demand moves net present value the most", titleMeaning),
    subtitle: text(
      "Northline rail extension, net present value ($M), 2027 to 2056. One input at a time, % of base case.",
      subtitleMeaning,
    ),
    baseline: reference(50, "the base-case outcome in the same units as the plotted outcomes"),
    baselineLabel: filled("Base case", "the name of the common base-case outcome"),
    assumptions: series(
      [
        ["Passenger demand", [85, 115, 13, 87]],
        ["Construction cost", [90, 110, 74, 26]],
        ["Ticket price", [90, 110, 32, 68]],
        ["Maintenance cost", [85, 115, 60, 40]],
      ],
      { min: 1, max: rules.listed },
      "2 to 6 reading best, [input name, [lower input, higher input, lower-input outcome, higher-input outcome]] rows; null for a missing value",
    ),
    inputSuffix: text("%", "text after each tested input value; use a space first if needed"),
    suffix: text("", suffixMeaning),
    source: sourceProperty,
  },
  variants: [],
  advice,
  build: ({ source, title, subtitle, baseline, baselineLabel, assumptions, inputSuffix, suffix }, kit) => {
    if (baseline === null)
      throw new BlockPropertyError("baseline", "tornado: supply the base-case outcome before drawing the chart.")
    if (assumptions.length > rules.most)
      advise(
        "assumptions",
        "block-count",
        `${String(assumptions.length)} assumptions are more than the ${String(rules.most)} a tornado reads well with. ${advice}`,
      )
    if (assumptions.length < rules.fewest)
      advise(
        "assumptions",
        "block-count",
        "A tornado ranks 2 assumptions or more, and this one has 1. Add the other inputs, or state its effect in a sentence.",
      )
    const keys = keysOf(assumptions.map(([name]) => name))
    const rows = assumptions
      .map(([name, values], at) => {
        if (values.length !== rules.fields)
          throw new BlockPropertyError(
            "assumptions",
            `tornado: ${name} needs two input values and their two outcomes in that order.`,
          )
        const [low, high, afterLow, afterHigh] = values
        if (low != null && high != null && low >= high)
          throw new BlockPropertyError(
            "assumptions",
            `tornado: the lower tested input for ${name} must be below its higher input.`,
          )
        const complete = low != null && high != null && afterLow != null && afterHigh != null
        return {
          name,
          key: keys[at]!,
          inputs: complete ? [low, high] : [],
          outcomes: complete ? [afterLow, afterHigh] : [],
        }
      })
      .toSorted((a, b) => swing(b) - swing(a) || 0)
    const inputs = digitsOf(rows.flatMap((row) => row.inputs))
    const outcomes = [baseline, ...rows.flatMap((row) => row.outcomes)]
    const ticks = intervalTicks(outcomes, kit.number("{layout.region.intervalPlot.axisRoom}"))
    const digits = digitsOf(outcomes)
    const first = rows[0]!
    const [lower, higher] = first.outcomes
    const sideOf = (x: number, other: number, first: boolean): "left" | "right" =>
      x < baseline || (x === baseline && (other > baseline || (other === baseline && first))) ? "left" : "right"
    const firstSplit = Math.sign((lower ?? baseline) - baseline) === Math.sign((higher ?? baseline) - baseline)
    const plotWidth = kit.number("{layout.region.stack.w}") - kit.number("{layout.region.tornadoNames.w}")
    const { key, labels } = kit.legendNames(
      tests.map(({ words, tone }) => ({ part: "bar", words, props: { tone } })),
      lower === undefined || higher === undefined || lower === higher
        ? []
        : [
            first.outcomes.map((x, at) => {
              const scenario = tests[at]!
              const side = sideOf(x, first.outcomes[1 - at]!, at === 0)
              return {
                place: { plot: { x, y: intervalRow(0) + (firstSplit ? scenario.offset * half : 0) } },
                side,
                part: "value-label",
                text: `${scenario.words}\n${shown(first.inputs[at]!, inputs, inputSuffix)}`,
                w:
                  ((side === "left" ? x - ticks.low : ticks.high - x) / (ticks.high - ticks.low)) * plotWidth +
                  kit.number("{gap.group}"),
                h: firstSplit
                  ? kit.number("{sizing.tornadoMark.paired}")
                  : kit.number("{sizing.tornadoRow}") + kit.number("{gap.group}"),
              }
            }),
          ],
    )
    const marks = rows.flatMap(({ key, inputs: tested, outcomes: effects }, at): readonly Child[] => {
      const y = intervalRow(at)
      const [a, b] = effects
      if (a === undefined || b === undefined) return [unavailable(kit, key, ticks.low, y)]
      const sameSide = Math.sign(a - baseline) === Math.sign(b - baseline)
      return tests.flatMap(({ end, tone, offset }, i) => {
        const x = effects[i]!
        const row = sameSide ? y + offset * half : y
        const side = sideOf(x, effects[1 - i]!, i === 0)
        return [
          ...(x === baseline
            ? []
            : [
                kit.part(
                  "bar",
                  { name: `${end}: ${key}`, tone },
                  {
                    plot: { x: [Math.min(x, baseline), Math.max(x, baseline)], y: row },
                    sizing: {
                      w: "fixed",
                      h: "fill",
                      maxH: sameSide ? "{sizing.tornadoMark.paired}" : "{sizing.tornadoMark}",
                    },
                  },
                ),
              ]),
          ...(at === 0 && labels.length > 0
            ? []
            : [
                endpoint(kit, {
                  name: `${end} input: ${key}`,
                  value: tested[i]!,
                  digits: inputs,
                  suffix: inputSuffix,
                  side,
                  x,
                  y: row,
                }),
              ]),
        ]
      })
    })
    const baselineWords = `${baselineLabel}: ${shown(baseline, digits, suffix)}`
    const plot = intervalValuePlot(
      {
        rows,
        pitch: "{sizing.tornadoRow}",
        axisPitch: "{sizing.tornadoTick}",
        nameWidth: "{layout.region.tornadoNames.w}",
        ticks,
        reference: baseline,
        words: baselineWords,
        marks: [...marks, ...labels],
      },
      kit,
    )
    return intervalFrame(
      "Tornado",
      "{layout.region.stack.w}",
      { title, subtitle, source },
      plainAccentIn(plot, "Reference label", baselineWords) as typeof plot,
      kit,
      key,
    )
  },
})
