import { BlockPropertyError, blockRules, filled, keysOf, list, type Property, text, counts } from "../block-props.js"
import { fixedFacts } from "../fixed-facts.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { chartFrame, shown, subtitleMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"

const rules = blockRules({
  w: 1200,
  h: 410,
  ...counts({ minimumRows: 2, standardRows: 5, most: 10 }),
  rowHeight: 48,
  regularDirectionRoom: 48,
  wrapRoom: 56,
  wrapShare: 1.7,
  ...counts({ oneLineChars: 31, axisRows: 3 }),
  bodyHeight: 680,
  ...counts({ intervalFields: 3, weightedFields: 4 }),
  nameEnd: 0.4,
  from: 0.43,
  to: 0.7,
  valueStart: 0.73,
  rowGap: 0.45,
  directionGap: 0.95,
  compactDirectionGap: 1.5,
  directionInset: 0.035,
  ...counts({ headingGap: 1 }),
  rounding: fixedFacts.forestIntervalFractionDigits,
  maxSquare: 24,
  exponentLimit: 16,
  ...counts({ ticks: 4 }),
  sampleRatio: 0.842132009,
  sampleLower: 0.742011849,
  sampleUpper: 0.955761451,
})
const advice =
  "Split the results across slides and repeat the scale and direction labels, or report one estimate in text."
const flat = { t: 0, r: 0, b: 0, l: 0 }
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
    ["Aspen · 2021", [0.74, 0.55, 0.99, 18.548]],
    ["Cedar · 2022", [0.88, 0.65, 1.19, 17.523]],
    ["Maple · 2023", [0.79, 0.64, 0.98, 35.297]],
    ["Birch · 2024", [1.05, 0.78, 1.41, 18.282]],
    ["Spruce · 2025", [0.83, 0.56, 1.23, 10.351]],
  ],
  rules.most,
  `up to ten rows, each ${study.type}. ${advice}`,
)
const samplePooled: Interval = [rules.sampleRatio, rules.sampleLower, rules.sampleUpper]
const sampleMethod = "random-effects, inverse-variance"
const sampleKey = JSON.stringify(studiesProperty.default)
const summary: Property<Interval | null | "sample"> = {
  type: "[pooled estimate, lower bound, upper bound], null, or sample for the built-in studies",
  default: "sample",
  accepts: (value): value is Interval | null | "sample" => value === "sample" || value === null || isInterval(value),
}

function pooledOf(studies: readonly Study[], pooled: Interval | null | "sample") {
  return pooled === "sample" ? (JSON.stringify(studies) === sampleKey ? samplePooled : null) : pooled
}

const checkInterval = ([estimate, lower, upper]: Interval, field: string) => {
  if (lower <= 0 || lower > estimate || estimate > upper || lower === upper)
    throw new BlockPropertyError(
      field,
      "Use positive ratios and ordered confidence bounds that contain the estimate. Split mixed outcomes or measures into separately labelled plots.",
    )
}

function effectScale(intervals: readonly Interval[]) {
  const low = Math.min(-1, Math.floor(Math.log2(Math.min(...intervals.map(([, lower]) => lower)))))
  const high = Math.max(1, Math.ceil(Math.log2(Math.max(...intervals.map(([, , upper]) => upper)))))
  if (low < -rules.exponentLimit || high > rules.exponentLimit)
    throw new BlockPropertyError("studies", "The ratios span too wide a scale. Check the estimates or use a table.")
  const position = (exponent: number) => rules.from + ((exponent - low) / (high - low)) * (rules.to - rules.from)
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
  return kit.part("label", { name, text: words, size: "caption" }, { plot: { x, y } })
}

const resultToInterval = ([value, lower, upper]: Weighted): Interval => [value, lower, upper]

function estimate(kit: Kit, key: string, result: Interval, y: number, of: (ratio: number) => number, square?: number) {
  const [value, lower, upper] = result
  const plot = { x: of(value), y }
  return [
    kit.part("whisker", { name: `Interval: ${key}` }, { plot: { x: [of(lower), of(upper)], y } }),
    square === undefined
      ? kit.part(
          "milestone",
          { name: `Pooled estimate: ${key}`, shape: "diamond", size: "large", emphasis: "emphasised" },
          { plot },
        )
      : kit.part(
          "segment",
          { name: `Estimate: ${key}`, emphasis: "emphasised" },
          {
            box: { x: 0, y: 0, w: square, h: square, rotation: 0, flipH: false, flipV: false },
            sizing: { w: "fixed", h: "fixed" },
            plot,
          },
        ),
  ]
}

const wraps = (name: string) => name.length > rules.oneLineChars

const reported = ([value, lower, upper]: Interval) =>
  `${shown(value, rules.rounding, "")} (${shown(lower, rules.rounding, "")}–${shown(upper, rules.rounding, "")})`

function heightFor(studies: readonly Study[], pooled: Interval | null) {
  const rows = studies.length + Number(pooled !== null)
  return (
    rules.h +
    Math.max(0, rows - rules.standardRows) * rules.rowHeight +
    studies.filter(([name]) => wraps(name)).length * rules.wrapRoom
  )
}

export const forestPlot = defineBlock({
  name: "forest-plot",
  need: "prove",
  purpose: "Compare weighted hazard ratios and confidence intervals on a shared log scale.",
  guidance:
    "Supply study or subgroup rows in meaningful order and state the order. Use the same outcome and hazard ratio definition throughout, with 95% confidence bounds. Give weights on one common basis. Use null for a result that is not estimable. Add a pooled result only when appropriate, with the analysis method stated.",
  layout: "plot",
  minimum: ({ studies, pooled }, form) => ({
    w: rules.w,
    h: heightFor(studies, pooledOf(studies, pooled)) + (form === "regular" ? rules.regularDirectionRoom : 0),
  }),
  props: {
    title: text("Pooled hazard ratio of 0.84 favours treatment", titleMeaning),
    subtitle: text("Time to relapse, Northlake trial programme, Canada, 2021–2025", subtitleMeaning),
    orderNote: filled("Studies by enrolment year."),
    sourceLine: text("Illustrative study estimates."),
    studies: studiesProperty,
    pooled: summary,
    pooledMethod: text("", "the method for a pooled result, such as Random-effects, inverse variance"),
  },
  variants: [],
  forms: ["regular", "compact"],
  advice,
  build: ({ title, subtitle, orderNote, sourceLine, studies, pooled: requestedPool, pooledMethod }, kit, form) => {
    const pooled = pooledOf(studies, requestedPool)
    const method = requestedPool === "sample" ? sampleMethod : pooledMethod
    const count = studies.length + Number(pooled !== null)
    if (studies.length < rules.minimumRows || count > rules.most || heightFor(studies, pooled) > rules.bodyHeight)
      throw new BlockPropertyError("studies", `Show two to ten rows including any pooled result. ${advice}`)
    if (pooled !== null && method.trim() === "")
      throw new BlockPropertyError("pooledMethod", "Name the method used to pool the estimates.")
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
    const scale = effectScale(pooled === null ? intervals : [...intervals, pooled])
    const maxWeight = Math.max(
      ...studies.map(([, result]) => {
        const [, , , weight = 0] = result ?? []
        return weight
      }),
    )
    const longRows = studies.filter(([name]) => wraps(name)).length * rules.wrapShare
    const rowEnd = count + rules.headingGap + longRows
    const axis = rowEnd + rules.rowGap
    const zero = scale.of(1)
    let nextRow = 1 + rules.headingGap
    const marks = studies.flatMap(([name, result], at): Child[] => {
      const key = keys[at]!
      const wrapped = wraps(name) ? rules.wrapShare : 0
      const y = nextRow + wrapped * half
      nextRow += 1 + wrapped
      const [, , , weight = 0] = result ?? []
      return [
        rowText(kit, `Study: ${key}`, name, [0, rules.nameEnd], y),
        rowText(
          kit,
          `Interval text: ${key}`,
          result === null ? "Not estimable" : reported(resultToInterval(result)),
          [rules.valueStart, 1],
          y,
        ),
        ...(result === null
          ? []
          : estimate(kit, key, resultToInterval(result), y, scale.of, rules.maxSquare * Math.sqrt(weight / maxWeight))),
      ]
    })
    const plot: LayoutFrame = {
      type: "frame",
      name: "Rows",
      props: {
        sizing: { w: "fill", h: "fill", maxW: "{sizing.forestPlot.table}" },
        layout: {
          mode: "plot",
          x: { kind: "linear", min: 0, max: 1 },
          y: { kind: "band", count: count + Math.ceil(longRows) + rules.axisRows, share: 1 },
          padding: flat,
        },
      },
      children: [
        rowText(kit, "Study heading", "**Study**", [0, rules.nameEnd], 0),
        rowText(kit, "Effect heading", "**Hazard ratio**", [rules.valueStart, 1], 0),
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
              rowText(kit, "Pooled heading", "**Pooled estimate**", [0, rules.nameEnd], rowEnd),
              rowText(kit, "Pooled interval", reported(pooled), [rules.valueStart, 1], rowEnd),
              ...estimate(kit, "All studies", pooled, rowEnd, scale.of),
            ]),
        kit.part("reference-line", { name: "Effect axis" }, { plot: { x: [rules.from, rules.to], y: axis } }),
        ...scale.ticks.map(([x, ratio]) =>
          kit.part(
            "value-label",
            { name: `Ratio: ${String(ratio)}`, text: String(ratio), side: "below" },
            { plot: { x, y: axis } },
          ),
        ),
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
                x:
                  at === 0
                    ? (rules.from + zero) * half - rules.directionInset
                    : (zero + rules.to) * half + rules.directionInset,
                y: axis + (form === "regular" ? rules.directionGap : rules.compactDirectionGap),
                align: "top-center",
              },
            },
          ),
        ),
      ],
    }
    const note = [
      "Whiskers show 95% confidence intervals.",
      orderNote,
      "Square area shows weight.",
      ...(pooled === null ? [] : [`Pooled: ${method}.`]),
      sourceLine,
    ]
      .filter(Boolean)
      .join(" ")
    const frame = chartFrame("Forest plot", "{layout.region.body.w}", { title, subtitle }, plot, kit, note)
    return {
      ...frame,
      props: {
        ...frame.props,
        layout: { mode: "column", gap: "{space.100}", padding: flat, align: "top-left" },
      },
    }
  },
})
