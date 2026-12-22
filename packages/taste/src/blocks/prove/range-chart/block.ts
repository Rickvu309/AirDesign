import {
  advise,
  BlockPropertyError,
  filled,
  keysOf,
  reference,
  type Series,
  series,
  text,
  counts,
} from "../../../tree/index.js"
import type { Child } from "../../../tree/index.js"
import { digitsOf, shown, subtitleMeaning, suffixMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import {
  endpoint,
  intervalFrame,
  intervalValuePlot,
  intervalRow,
  intervalTicks,
  unavailable,
} from "../../../families/plots/index.js"
import { sourceProperty } from "../../../families/charts/index.js"

const rules = counts({ fewest: 2, most: 6, endpoints: 2 })
const advice = "Keep the methods the decision rests on and move extra methods to a table."

function methodsOf(standalone: readonly Series[], takeover: readonly Series[]) {
  const given = [...standalone, ...takeover]
  if (given.length === 0)
    throw new BlockPropertyError("standalone", "range-chart: give at least one method in standalone or takeover.")
  if (given.length < rules.fewest)
    advise(
      "standalone",
      "block-count",
      `1 method leaves nothing to compare; a range chart reads best with ${String(rules.fewest)} to ${String(rules.most)} across both bases. State the single range in text.`,
    )
  if (given.length > rules.most)
    advise(
      "standalone",
      "block-count",
      `${String(given.length)} methods are more than the ${String(rules.most)} a range chart reads well with across both bases. ${advice}`,
    )
  const keys = keysOf(given.map(([name]) => name))
  return given.map(([name, endpoints], at) => {
    const [low, high] = endpoints
    if (endpoints.length !== rules.endpoints || (low != null && high != null && low > high))
      throw new BlockPropertyError(
        at < standalone.length ? "standalone" : "takeover",
        `range-chart: give ${name} two bounds, low to high, or null for an unavailable endpoint.`,
      )
    return {
      name,
      key: keys[at]!,
      basis: at === 0 && standalone.length !== 0 ? "Standalone" : at === standalone.length ? "Takeover" : undefined,
      range: low != null && high != null ? { low, high } : null,
    }
  })
}

export const rangeChart = defineBlock({
  name: "range-chart",
  evidence: ["Estimates with uncertainty or distributions"],
  purpose: "Compare low-to-high estimates across methods on the same value axis against a named reference.",
  guidance:
    "Use one outcome and unit for all methods and the reference. Supply standalone and takeover methods separately and give enough detail to distinguish the year, comparable company set, or multiple. Methods stay in the supplied order within their basis. An unavailable endpoint marks the row unavailable.",
  layout: "plot",
  minimum: { w: "{sizing.rangeChart.minimum.w}", h: "{sizing.rangeChart.minimum.h}" },
  props: {
    title: text("Takeover methods value the shares above the current share price", titleMeaning),
    subtitle: text(
      "Brightline Software, $ per share, 28 November 2026. Peer multiple: 2026 price/earnings of listed peers.",
      subtitleMeaning,
    ),
    standalone: series(
      [
        ["2026 peer multiple", [37, 50]],
        ["2027 cash flow", [43, 55]],
      ],
      { min: 0, max: 64 },
      "a list of standalone [method, [low, high]] rows in the common outcome unit, null for a missing endpoint",
    ),
    takeover: series(
      [
        ["Software deals", [52, 65]],
        ["Buyout, 20% return", [54, 66]],
      ],
      { min: 0, max: 64 },
      "a list of takeover [method, [low, high]] rows in the common outcome unit, null for a missing endpoint",
    ),
    benchmark: reference(46, "the reference value in the same unit as the endpoints"),
    benchmarkLabel: filled("Current share price", "the name of the reference value"),
    suffix: text("", suffixMeaning),
    source: sourceProperty,
  },
  variants: [],
  advice,
  build: ({ source, title, subtitle, standalone, takeover, benchmark, benchmarkLabel, suffix }, kit) => {
    if (benchmark === null)
      throw new BlockPropertyError("benchmark", "range-chart: supply the named reference before drawing the chart.")
    const rows = methodsOf(standalone, takeover)
    const values = [benchmark, ...rows.flatMap(({ range }) => (range === null ? [] : [range.low, range.high]))]
    const ticks = intervalTicks(values, kit.number("{layout.region.intervalPlot.axisRoom}"))
    const digits = digitsOf(values)
    const marks = rows.flatMap(({ key, range }, at): readonly Child[] => {
      const y = intervalRow(at)
      if (range === null) return [unavailable(kit, key, ticks.low, y)]
      const { low, high } = range
      const labels = [endpoint(kit, { name: `Low: ${key}`, value: low, digits, suffix, side: "left", x: low, y })]
      if (low === high)
        return [
          kit.part("reference-line", { name: `Range: ${key}`, orientation: "vertical" }, { plot: { x: low, y } }),
          ...labels,
        ]
      return [
        kit.part(
          "range-bar",
          { name: `Range: ${key}`, edges: "flush", fill: "solid" },
          { plot: { x: [low, high], y }, sizing: { w: "fill", h: "fill", maxH: "{sizing.intervalMark}" } },
        ),
        ...labels,
        endpoint(kit, { name: `High: ${key}`, value: high, digits, suffix, side: "right", x: high, y }),
      ]
    })
    const plot = intervalValuePlot(
      {
        rows,
        pitch: "{sizing.rangeRow}",
        axisPitch: "{sizing.rangeTick}",
        nameWidth: "{layout.region.rangeMethods.w}",
        basisWidth: "{layout.region.rangeBasis.w}",
        ticks,
        reference: benchmark,
        words: `${benchmarkLabel}: ${shown(benchmark, digits, suffix)}`,
        marks,
      },
      kit,
    )
    return intervalFrame("Range chart", "{layout.region.stack.w}", { title, subtitle, source }, plot, kit)
  },
})
