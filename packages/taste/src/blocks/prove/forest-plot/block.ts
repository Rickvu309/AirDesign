import { sameValue } from "@airdesign/doom"
import {
  advise,
  BlockPropertyError,
  filled,
  keysOf,
  list,
  type Property,
  text,
  counts,
  whole,
} from "../../../tree/index.js"
import { number } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { type Child, type LayoutFrame, noPadding, originBox, plotFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { chartFrame, shown, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceProperty } from "../../../families/charts/index.js"

const rules = counts({
  minimumRows: 2,
  standardRows: 5,
  most: 10,
  listed: 30,
  crowdedLines: 18,
  oneLineChars: 31,
  axisRows: 3,
  intervalFields: 3,
  weightedFields: 4,
  ticks: 4,
})
const ratioSpan = whole(1, 65_536)
const minimumHeights = [
  [
    {
      compact: "{sizing.forestPlot.minimum.extra0.wrapped0.compact.h}",
      regular: "{sizing.forestPlot.minimum.extra0.wrapped0.regular.h}",
    },
    {
      compact: "{sizing.forestPlot.minimum.extra0.wrapped1.compact.h}",
      regular: "{sizing.forestPlot.minimum.extra0.wrapped1.regular.h}",
    },
    {
      compact: "{sizing.forestPlot.minimum.extra0.wrapped2.compact.h}",
      regular: "{sizing.forestPlot.minimum.extra0.wrapped2.regular.h}",
    },
    {
      compact: "{sizing.forestPlot.minimum.extra0.wrapped3.compact.h}",
      regular: "{sizing.forestPlot.minimum.extra0.wrapped3.regular.h}",
    },
    {
      compact: "{sizing.forestPlot.minimum.extra0.wrapped4.compact.h}",
      regular: "{sizing.forestPlot.minimum.extra0.wrapped4.regular.h}",
    },
  ],
  [
    {
      compact: "{sizing.forestPlot.minimum.extra1.wrapped0.compact.h}",
      regular: "{sizing.forestPlot.minimum.extra1.wrapped0.regular.h}",
    },
    {
      compact: "{sizing.forestPlot.minimum.extra1.wrapped1.compact.h}",
      regular: "{sizing.forestPlot.minimum.extra1.wrapped1.regular.h}",
    },
    {
      compact: "{sizing.forestPlot.minimum.extra1.wrapped2.compact.h}",
      regular: "{sizing.forestPlot.minimum.extra1.wrapped2.regular.h}",
    },
    {
      compact: "{sizing.forestPlot.minimum.extra1.wrapped3.compact.h}",
      regular: "{sizing.forestPlot.minimum.extra1.wrapped3.regular.h}",
    },
  ],
  [
    {
      compact: "{sizing.forestPlot.minimum.extra2.wrapped0.compact.h}",
      regular: "{sizing.forestPlot.minimum.extra2.wrapped0.regular.h}",
    },
    {
      compact: "{sizing.forestPlot.minimum.extra2.wrapped1.compact.h}",
      regular: "{sizing.forestPlot.minimum.extra2.wrapped1.regular.h}",
    },
    {
      compact: "{sizing.forestPlot.minimum.extra2.wrapped2.compact.h}",
      regular: "{sizing.forestPlot.minimum.extra2.wrapped2.regular.h}",
    },
    {
      compact: "{sizing.forestPlot.minimum.extra2.wrapped3.compact.h}",
      regular: "{sizing.forestPlot.minimum.extra2.wrapped3.regular.h}",
    },
  ],
  [
    {
      compact: "{sizing.forestPlot.minimum.extra3.wrapped0.compact.h}",
      regular: "{sizing.forestPlot.minimum.extra3.wrapped0.regular.h}",
    },
    {
      compact: "{sizing.forestPlot.minimum.extra3.wrapped1.compact.h}",
      regular: "{sizing.forestPlot.minimum.extra3.wrapped1.regular.h}",
    },
    {
      compact: "{sizing.forestPlot.minimum.extra3.wrapped2.compact.h}",
      regular: "{sizing.forestPlot.minimum.extra3.wrapped2.regular.h}",
    },
  ],
  [
    {
      compact: "{sizing.forestPlot.minimum.extra4.wrapped0.compact.h}",
      regular: "{sizing.forestPlot.minimum.extra4.wrapped0.regular.h}",
    },
    {
      compact: "{sizing.forestPlot.minimum.extra4.wrapped1.compact.h}",
      regular: "{sizing.forestPlot.minimum.extra4.wrapped1.regular.h}",
    },
  ],
  [
    {
      compact: "{sizing.forestPlot.minimum.extra5.wrapped0.compact.h}",
      regular: "{sizing.forestPlot.minimum.extra5.wrapped0.regular.h}",
    },
  ],
] as const
const advice =
  "Split the results across slides and repeat the scale and direction labels, or report one estimate in text."
const pair = 2
const half = 1 / 2
const nameOf = filled("")

type Interval = readonly [estimate: number, lower: number, upper: number]
type Weighted = readonly [estimate: number, lower: number, upper: number, weight: number]
type Study = readonly [name: string, result: Weighted | null]

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)
const isInterval = (value: unknown): value is Interval =>
  Array.isArray(value) && value.length === rules.intervalFields && value.every(finite)
const isWeighted = (value: unknown): value is Weighted =>
  Array.isArray(value) && value.length === rules.weightedFields && value.every(finite)

const study: Property<Study> = {
  type: "[study or subgroup name, [estimate, lower bound, upper bound, weight] or null]",
  default: ["", null],
  accepts: (value): value is Study =>
    Array.isArray(value) &&
    value.length === pair &&
    nameOf.accepts(value[0]) &&
    (value[1] === null || isWeighted(value[1])),
}

const studiesProperty = list(
  study,
  [
    ["Aspen 2021", [0.74, 0.55, 0.99, 18.548]],
    ["Cedar 2022", [0.88, 0.65, 1.19, 17.523]],
    ["Maple 2023", [0.79, 0.64, 0.98, 35.297]],
    ["Birch 2024", [1.05, 0.78, 1.41, 18.282]],
    ["Spruce 2025", [0.83, 0.56, 1.23, 10.351]],
  ],
  rules.listed,
  `study rows, each ${study.type}. ${String(rules.minimumRows)} to ${String(rules.most)} displayed rows read best, including a pooled result. A name over ${String(rules.oneLineChars)} characters takes two rows. Include at least one estimable study. Give positive ratios and weights and distinct positive bounds that contain the estimate. Set pooled to null for studies alone. ${advice}`,
)
const samplePooled: Interval = [
  number(0.842132009, "the sample pooled estimate").default,
  number(0.742011849, "the sample lower bound").default,
  number(0.955761451, "the sample upper bound").default,
]
const sampleMethod = "random-effects, inverse-variance"
const measured = (studies: readonly Study[]) => studies.map(([, values]) => values)
const sampleValues = measured(studiesProperty.default)
const summary: Property<Interval | null | "sample"> = {
  type: "[pooled estimate, lower bound, upper bound], null, or sample for the built-in studies",
  default: "sample",
  accepts: (value): value is Interval | null | "sample" => value === "sample" || value === null || isInterval(value),
}

function pooledOf(studies: readonly Study[], pooled: Interval | null | "sample") {
  return pooled === "sample" ? (sameValue(measured(studies), sampleValues) ? samplePooled : null) : pooled
}

const checkInterval = ([estimate, lower, upper]: Interval, field: string) => {
  if (lower <= 0 || lower > estimate || estimate > upper || lower === upper)
    throw new BlockPropertyError(
      field,
      "Use positive ratios and ordered confidence bounds that contain the estimate. Split mixed outcomes or measures into separately labelled plots.",
    )
}

function effectScale(intervals: readonly Interval[], from: number, to: number) {
  const low = Math.min(-1, Math.floor(Math.log2(Math.min(...intervals.map(([, lower]) => lower)))))
  const high = Math.max(1, Math.ceil(Math.log2(Math.max(...intervals.map(([, , upper]) => upper)))))
  if (!ratioSpan.accepts(Math.max(2 ** -low, 2 ** high)))
    throw new BlockPropertyError("studies", "The ratios span too wide a scale. Check the estimates or use a table.")
  const position = (exponent: number) => from + ((exponent - low) / (high - low)) * (to - from)
  const tickStep = Math.ceil((high - low) / rules.ticks)
  const ticks = [
    ...new Set([
      low,
      0,
      high,
      ...Array.from({ length: Math.floor((high - low) / tickStep) + 1 }, (_, at) => low + at * tickStep),
    ]),
  ].sort((a, b) => a - b)
  return {
    of: (ratio: number) => position(Math.log2(ratio)),
    ticks: ticks.map((each) => [position(each), 2 ** each] as const),
  }
}

function rowText(kit: Kit, name: string, words: string, x: readonly [number, number], y: number) {
  const part = name.startsWith("Interval text: ") || name === "Pooled interval" ? "value-label" : "label"
  return kit.part(
    part,
    { name, text: words, ...(part === "value-label" ? { side: "none" } : { size: "caption" }) },
    { plot: { x, y } },
  )
}

const resultToInterval = ([value, lower, upper]: Weighted): Interval => [value, lower, upper]

function estimate(kit: Kit, key: string, result: Interval, y: number, of: (ratio: number) => number, square?: number) {
  const [value, lower, upper] = result
  const plot = { x: of(value), y }
  return [
    kit.part("whisker", { name: `Interval: ${key}` }, { plot: { x: [of(lower), of(upper)], y } }),
    square === undefined
      ? kit.part("point", { name: `Pooled estimate: ${key}`, shape: "diamond", emphasis: "emphasised" }, { plot })
      : kit.part(
          "point",
          { name: `Estimate: ${key}`, shape: "square", emphasis: "emphasised" },
          {
            box: originBox(square, square),
            sizing: { w: "fixed", h: "fixed" },
            plot,
          },
        ),
  ]
}

const wraps = (name: string) => name.length > rules.oneLineChars

const reported = ([value, lower, upper]: Interval) =>
  `${shown(value, fixedFacts.forestIntervalFractionDigits, "")} (${shown(lower, fixedFacts.forestIntervalFractionDigits, "")}–${shown(upper, fixedFacts.forestIntervalFractionDigits, "")})`

const [shortest, nextShortest] = minimumHeights[0]
const [tallest] = minimumHeights.at(-1)!

function heightFor(studies: readonly Study[], pooled: Interval | null, form: "regular" | "compact", kit: Kit) {
  const rows = studies.length + Number(pooled !== null)
  const wrapped = studies.filter(([name]) => wraps(name)).length
  const extra = Math.max(0, rows - rules.standardRows)
  const known = minimumHeights[extra]?.[wrapped]
  if (known !== undefined) return known[form]
  const crowded = Math.max(0, rows + rules.axisRows - rules.crowdedLines) * kit.labelSize("0").h
  const wrap = kit.number(nextShortest[form]) - kit.number(shortest[form])
  return kit.number((minimumHeights[extra]?.[0] ?? tallest)[form]) + crowded + wrapped * wrap
}

export const forestPlot = defineBlock({
  name: "forest-plot",
  evidence: ["Estimates with uncertainty or distributions"],
  purpose: "Compare weighted hazard ratios and confidence intervals on a shared log scale.",
  guidance:
    "Supply study or subgroup rows in meaningful order and state the order. Use the same outcome and hazard ratio definition throughout, with 95% confidence bounds. Give weights on one common basis. Use null for a result that is not estimable. Add a pooled result only when appropriate, with the analysis method stated.",
  layout: "plot",
  minimum: ({ studies, pooled }, form, kit) => ({
    w: "{sizing.forestPlot.minimum.w}",
    h: heightFor(studies, pooledOf(studies, pooled), form, kit),
  }),
  props: {
    title: text("Pooled hazard ratio of 0.84 favours treatment", titleMeaning),
    subtitle: text("Time to relapse, Northlake trial programme, Canada, 2021–2025", subtitleMeaning),
    orderNote: filled("Studies by enrolment year."),
    source: sourceProperty,
    studies: studiesProperty,
    pooled: summary,
    pooledMethod: text("", "the method for a pooled result, such as Random-effects, inverse variance"),
  },
  renamed: { sourceLine: "source" },
  variants: [],
  forms: ["regular", "compact"],
  advice,
  build: ({ title, subtitle, orderNote, source, studies, pooled: requestedPool, pooledMethod }, kit, form) => {
    const pooled = pooledOf(studies, requestedPool)
    const method = pooledMethod.trim() === "" && requestedPool === "sample" ? sampleMethod : pooledMethod
    const count = studies.length + Number(pooled !== null)
    if (studies.length > 0 && studies.length < rules.minimumRows)
      advise(
        "studies",
        "block-count",
        `1 study leaves nothing to compare; a forest plot reads best with ${String(rules.minimumRows)} or more. Report one estimate in text.`,
      )
    if (count > rules.most)
      advise(
        "studies",
        "block-count",
        `${String(count)} rows, including any pooled result, are more than the ${String(rules.most)} a forest plot reads well with. Split the results across slides and repeat the scale and direction labels.`,
      )
    if (pooled !== null && method.trim() === "")
      throw new BlockPropertyError("pooledMethod", "Name the method used to pool the estimates.")
    if (pooled === null && pooledMethod.trim() !== "")
      throw new BlockPropertyError(
        "pooledMethod",
        'A pooled method is drawn only with a pooled result. Give the result in pooled, or set pooledMethod to "".',
      )
    const keys = keysOf(studies.map(([name]) => name))
    const intervals = studies.flatMap(([, result]) => {
      if (result === null) return []
      const [value, lower, upper, weight] = result
      const bounds: Interval = [value, lower, upper]
      checkInterval(bounds, "studies")
      if (weight <= 0) throw new BlockPropertyError("studies", "Give a positive weight for each estimable result.")
      return [bounds]
    })
    if (intervals.length === 0)
      throw new BlockPropertyError("studies", "Give at least one estimable study to set the effect scale.")
    if (pooled !== null) checkInterval(pooled, "pooled")
    const from = kit.number("{layout.region.forestPlot.axisFrom}")
    const to = kit.number("{layout.region.forestPlot.axisTo}")
    const scale = effectScale(pooled === null ? intervals : [...intervals, pooled], from, to)
    const maxWeight = Math.max(
      ...studies.map(([, result]) => {
        const [, , , weight = 0] = result ?? []
        return weight
      }),
    )
    const wrapShare = kit.number("{layout.region.forestPlot.wrapShare}")
    const nameEnd = kit.number("{layout.region.forestPlot.nameEnd}")
    const valueStart = kit.number("{layout.region.forestPlot.valueStart}")
    const maxSquare = kit.number("{sizing.forestPlot.largestSquare}")
    const longRows = studies.filter(([name]) => wraps(name)).length * wrapShare
    const firstStudyRow = kit.number("{layout.region.forestPlot.firstStudyRow}")
    const rowEnd = firstStudyRow + count - 1 + longRows
    const axis = rowEnd + kit.number("{layout.region.forestPlot.axisGap}")
    const zero = scale.of(1)
    let nextRow = firstStudyRow
    const marks = studies.flatMap(([name, result], at): Child[] => {
      const key = keys[at]!
      const wrapped = wraps(name) ? wrapShare : 0
      const y = nextRow + wrapped * half
      nextRow += 1 + wrapped
      const [, , , weight = 0] = result ?? []
      return [
        rowText(kit, `Study: ${key}`, name, [0, nameEnd], y),
        rowText(
          kit,
          `Interval text: ${key}`,
          result === null ? "Not estimable" : reported(resultToInterval(result)),
          [valueStart, 1],
          y,
        ),
        ...(result === null
          ? []
          : estimate(kit, key, resultToInterval(result), y, scale.of, maxSquare * Math.sqrt(weight / maxWeight))),
      ]
    })
    const directionInset = kit.number("{layout.region.forestPlot.directionInset}")
    const directionGap = kit.number(
      form === "regular"
        ? "{layout.region.forestPlot.directionGap}"
        : "{layout.region.forestPlot.compact.directionGap}",
    )
    const plot: LayoutFrame = plotFrame(
      "Rows",
      {
        sizing: { w: "fill", h: "fill", maxW: "{sizing.forestPlot.table}" },
        x: { kind: "linear", min: 0, max: 1 },
        y: { kind: "band", count: count + Math.ceil(longRows) + rules.axisRows, share: 1 },
      },
      [
        rowText(kit, "Study heading", "**Study**", [0, nameEnd], 0),
        rowText(kit, "Effect heading", "**Hazard ratio**", [valueStart, 1], 0),
        kit.part(
          "reference-line",
          { name: "No effect", orientation: "vertical" },
          { plot: { x: zero, y: [half, axis] } },
        ),
        ...marks,
        ...(pooled === null
          ? []
          : [
              kit.part("gridline", { name: "Pooled separator" }, { plot: { y: rowEnd - half } }),
              rowText(kit, "Pooled heading", "**Pooled estimate**", [0, nameEnd], rowEnd),
              rowText(kit, "Pooled interval", reported(pooled), [valueStart, 1], rowEnd),
              ...estimate(kit, "All studies", pooled, rowEnd, scale.of),
            ]),
        kit.part("value-axis", {
          name: "Effect",
          baseline: "default",
          baselineName: "Effect axis",
          baselineSpan: [from, to],
          side: "bottom",
          at: axis,
          spacing: "close",
          ticks: scale.ticks.map(([at, ratio]) => ({ at, text: String(ratio), key: String(ratio) })),
        }),
        ...["treatment", "control"].map((word, at) =>
          kit.part(
            "label",
            {
              name: `Direction: ${word}`,
              text: `Favours ${word}`,
              size: "caption",
              fit: "hug",
              align: "center",
            },
            {
              plot: {
                x: at === 0 ? (from + zero) * half - directionInset : (zero + to) * half + directionInset,
                y: axis + directionGap,
                align: "top-center",
              },
            },
          ),
        ),
      ],
    )
    const note = [
      "Whiskers show 95% confidence intervals.",
      orderNote,
      "Square area shows weight.",
      ...(pooled === null ? [] : [`Pooled: ${method}.`]),
    ]
      .filter(Boolean)
      .join(" ")
    const frame = chartFrame("Forest plot", "{layout.region.body.w}", { title, subtitle, source }, plot, kit, note)
    return {
      ...frame,
      props: {
        ...frame.props,
        layout: { mode: "column", gap: "{space.100}", padding: noPadding, align: "top-left" },
      },
    }
  },
})
