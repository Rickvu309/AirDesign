import { BlockPropertyError, filled, keysOf, reference, series, text, counts } from "../block-props.js"
import { type Child, originBox } from "../block-tree.js"
import { digitsOf, shown, subtitleMeaning, suffixMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"
import { endpoint, intervalFrame, intervalRow, intervalTicks, intervalValuePlot, unavailable } from "./interval-plot.js"
import { sourceProperty } from "./source-line.js"

const rules = counts({ fewest: 2, most: 6, fields: 4 })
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
  need: "prove",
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
      { min: rules.fewest, max: 64 },
      "2 to 6 [input name, [lower input, higher input, lower-input outcome, higher-input outcome]] rows; null for a missing value",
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
      throw new BlockPropertyError("assumptions", `tornado: show at most six assumptions. ${advice}`)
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
    const width = kit.number("{layout.region.body.w}")
    const roomy = rows.length < rules.most && width > kit.number("{layout.region.stack.w}")
    const pitch = roomy ? "{sizing.tornadoRow.roomy}" : "{sizing.tornadoRow}"
    const axisPitch = roomy ? "{sizing.tornadoTick.roomy}" : "{sizing.tornadoTick}"
    const plotWidth = width - kit.number("{layout.region.tornadoNames.w}")
    const hairline = kit.number("{sizing.rule}")
    const pairOffset = kit.number("{layout.region.tornado.pairOffset}")
    const { key, labels } = kit.legendNames(
      tests.map(({ words, tone }) => ({ part: "bar", words, props: { tone } })),
      lower === undefined || higher === undefined || lower === higher
        ? []
        : [
            first.outcomes.map((x, at) => {
              const scenario = tests[at]!
              const side = sideOf(x, first.outcomes[1 - at]!, at === 0)
              return {
                place: { plot: { x, y: intervalRow(0) + (firstSplit ? scenario.offset * pairOffset : 0) } },
                side,
                part: "value-label",
                text: `${scenario.words}\n${shown(first.inputs[at]!, inputs, inputSuffix)}`,
                w:
                  ((side === "left" ? x - ticks.low : ticks.high - x) / (ticks.high - ticks.low)) * plotWidth +
                  kit.number("{gap.group}"),
                h: firstSplit
                  ? kit.number("{sizing.tornadoMark.paired}")
                  : kit.number(pitch) + kit.number("{gap.group}"),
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
        const row = sameSide ? y + offset * pairOffset : y
        const side = sideOf(x, effects[1 - i]!, i === 0)
        const narrow = (Math.abs(x - baseline) / (ticks.high - ticks.low)) * plotWidth < hairline
        return [
          ...(x === baseline
            ? []
            : [
                kit.part(
                  "bar",
                  { name: `${end}: ${key}`, tone },
                  {
                    ...(narrow
                      ? {
                          box: originBox("{sizing.rule}", 0),
                          plot: { x, y: row, align: side === "left" ? "center-right" : "center-left" },
                        }
                      : { plot: { x: [Math.min(x, baseline), Math.max(x, baseline)], y: row } }),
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
    const plot = intervalValuePlot(
      {
        rows,
        pitch,
        axisPitch,
        nameWidth: "{layout.region.tornadoNames.w}",
        ticks,
        reference: baseline,
        words: `${baselineLabel}: ${shown(baseline, digits, suffix)}`,
        marks: [...marks, ...labels],
      },
      kit,
    )
    return intervalFrame("Tornado", "{layout.region.body.w}", { title, subtitle, source }, plot, kit, key)
  },
})
