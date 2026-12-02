import { choice, type Emphasis, focusIn, type Row, keysOf, counts } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Ticks } from "../nice-ticks.js"
import type { Kit } from "../parts/define-part.js"
import { sourceLine } from "./source-line.js"

export const plotLabelHeight = (kit: Kit) =>
  kit.number("{layout.region.body.h}") * kit.number("{layout.region.chart.labelPlotShare}")

export const order = (fallback: "ranked" | "given") => choice(["ranked", "given"], fallback)
export const titleMeaning = 'text in bold stating the finding, or "" if the slide title already does'
export const subtitleMeaning = "text naming the measure, scope, period and unit"
export const focusMeaning = 'text matching the row the title is about, or "" to paint every row in the accent'
export const suffixMeaning = "text after every value, such as %"
export const noteMeaning =
  'text under the chart saying why a period has no value, such as "2020: no survey"; needed when a value is null'

const rules = counts({ periodNames: 12, printedDigits: 3, fullCountLimit: 10_000 })

export const lastOf = (values: readonly (number | null)[]) => values.findLastIndex((value) => value !== null)

function namedPeriods(count: number): ReadonlySet<number> {
  const every = Math.ceil(count / rules.periodNames)
  const last = count - 1
  const named = Array.from({ length: count }, (_, i) => i).filter(
    (i) => i === last || (i % every === 0 && last - i >= every),
  )
  return new Set(named)
}

const hug = { w: "hug", h: "hug" } as const

const tickLabel = (ticks: Ticks, tick: number, i: number, kit: Kit) =>
  kit.part(
    "label",
    { name: `Tick ${String(i + 1)}`, text: ticks.printed[i], emphasis: "muted", size: "caption", side: "left" },
    { plot: { x: "start", y: tick }, sizing: hug },
  )

export const valueTicks = (ticks: Ticks, kit: Kit) =>
  ticks.at.flatMap((tick, i) => [
    ...(tick === 0 ? [] : [kit.part("gridline", { name: `Gridline ${String(i + 1)}` }, { plot: { y: tick } })]),
    tickLabel(ticks, tick, i, kit),
  ])

export const axisTicks = (ticks: Ticks) =>
  ticks.at.map((at, i) => ({
    at,
    text: ticks.printed[i]!,
    name: `Tick ${String(i + 1)}`,
    gridlineName: `Gridline ${String(i + 1)}`,
  }))

export const chartValueAxis = (ticks: Ticks, kit: Kit) =>
  kit.part("value-axis", {
    ticks: axisTicks(ticks),
    gridlines: "nonzero",
    emphasis: "muted",
  })

export const zeroAxis = (kit: Kit, orientation: "vertical" | "horizontal") =>
  kit.part("value-axis", {
    name: "Zero axis",
    ticks: [],
    side: orientation === "vertical" ? "left" : "bottom",
    baseline: "default",
    baselineAt: 0,
    baselineName: "Zero line",
    baselineAlign: orientation === "vertical" ? "before" : "after",
  })

export const valueLabels = (ticks: Ticks, kit: Kit) => ticks.at.map((tick, i) => tickLabel(ticks, tick, i, kit))

export const acrossLabels = (ticks: Ticks, y: number, kit: Kit) =>
  ticks.at.map((tick, i) =>
    kit.part(
      "label",
      {
        name: `Across tick ${String(i + 1)}`,
        text: ticks.printed[i],
        emphasis: "muted",
        size: "caption",
        side: "below",
      },
      { plot: { x: tick, y }, sizing: hug },
    ),
  )

export function periodLabels(periods: readonly string[], y: number, kit: Kit) {
  const named = namedPeriods(periods.length)
  const keys = keysOf(periods)
  return periods.flatMap((period, i) =>
    named.has(i)
      ? [
          kit.part(
            "label",
            { name: `Period: ${keys[i]!}`, text: period, emphasis: "muted", size: "caption", side: "below" },
            { plot: { x: i, y } },
          ),
        ]
      : [],
  )
}

export const chartTimeAxis = (periods: readonly string[], y: number, kit: Kit) =>
  kit.part("time-axis", { name: "Time axis", mode: "plot" }, { children: periodLabels(periods, y, kit) })

const isOther = ([name]: Row) => Number(name === "Other")
const isMissing = ([, value]: Row) => Number(value === null)

export function ordered(rows: readonly Row[], order: "ranked" | "given"): readonly Row[] {
  if (order === "given") return rows
  return rows.toSorted((a, b) => isOther(a) - isOther(b) || isMissing(a) - isMissing(b) || (b[1] ?? 0) - (a[1] ?? 0))
}

export function valueScale(rows: readonly Row[]) {
  const values = rows.flatMap(([, value]) => (value === null ? [] : [value]))
  const min = Math.min(0, ...values)
  const max = Math.max(0, ...values)
  return { kind: "linear", min, max: max > min ? max : min + 1 } as const
}

const minus = "−"
const places = (value: number) => String(Math.abs(value)).split(".")[1]?.length ?? 0

export const digitsOf = (values: readonly (number | null)[]) =>
  Math.max(0, ...values.map((value) => (value === null ? 0 : places(value))))

export const shown = (value: number, digits: number, suffix: string) =>
  `${value < 0 ? minus : ""}${Math.abs(value).toFixed(digits)}${suffix}`

const conciseFigures = new Intl.NumberFormat("en", {
  maximumSignificantDigits: rules.printedDigits,
  notation: "compact",
})

export const conciseValue = (value: number, suffix = "") =>
  `${value < 0 ? minus : ""}${conciseFigures.format(Math.abs(value))}${suffix}`

export function conciseTotal(total: number, largestPart: number, suffix: string): string {
  const extraDigits = total === 0 ? 0 : Math.floor(Math.log10(total)) - Math.floor(Math.log10(largestPart))
  const figures = new Intl.NumberFormat("en", { maximumSignificantDigits: rules.printedDigits + extraDigits })
  return `${figures.format(total)}${suffix}`
}

const wholeCounts = new Intl.NumberFormat("en", { maximumFractionDigits: 0 })

export const countValue = (value: number) =>
  Number.isInteger(value) && Math.abs(value) < rules.fullCountLimit
    ? `${value < 0 ? minus : ""}${wholeCounts.format(Math.abs(value))}`
    : conciseValue(value)

export const signed = (value: number, digits: number, suffix: string) =>
  `${value < 0 ? "" : "+"}${shown(value, digits, suffix)}`

export function printed(rows: readonly Row[], suffix: string, missing = "No data"): readonly string[] {
  const digits = digitsOf(rows.map(([, value]) => value))
  return rows.map(([, value]) => (value === null ? missing : shown(value, digits, suffix)))
}

export function lit(block: string, rows: readonly Row[], focus: string) {
  focusIn(
    block,
    focus,
    rows.map(([name]) => name),
  )
  return {
    mark: (name: string): Emphasis => (focus === "" ? "default" : name === focus ? "emphasised" : "muted"),
    value: ([name, value]: Row): Emphasis => (name === focus ? "emphasised" : value === null ? "muted" : "default"),
  }
}

const swatchBox = {
  x: 0,
  y: 0,
  w: "{sizing.marker.small}",
  h: "{sizing.marker.small}",
  rotation: 0,
  flipH: false,
  flipV: false,
} as const

export type KeyEntry = {
  readonly key: string
  readonly words: string
  readonly name: string
  readonly swatch: Readonly<Record<string, unknown>>
  readonly mark?: "segment" | "heat-cell" | "bar"
}

export function swatchKey(entries: readonly KeyEntry[], kit: Kit): LayoutFrame {
  return {
    type: "frame",
    name: "Key",
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: {
        mode: "row",
        gap: "{gap.group}",
        padding: { t: 0, r: 0, b: 0, l: 0 },
        align: "center-left",
        wrap: true,
      },
    },
    children: entries.map(({ key, words, name, swatch, mark = "segment" }) => ({
      type: "frame",
      name: `Key: ${key}`,
      props: {
        sizing: { w: "hug", h: "hug" },
        layout: { mode: "row", gap: "{space.100}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-left" },
      },
      children: [
        kit.part(mark, { ...swatch, name: `Swatch: ${key}` }, { box: swatchBox, sizing: { w: "fixed", h: "fixed" } }),
        kit.part("label", { name, text: words, size: "caption" }, { sizing: { w: "hug", h: "hug" } }),
      ],
    })),
  }
}

export function chartHeader(header: { readonly title: string; readonly subtitle: string }, kit: Kit): LayoutFrame {
  return {
    type: "frame",
    name: "Header",
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
    },
    children: [
      ...(header.title === "" ? [] : [kit.part("header", { name: "Title", text: header.title, size: "small" })]),
      ...(header.subtitle === "" ? [] : [kit.part("caption", { name: "Subtitle", text: header.subtitle })]),
    ],
  }
}

export function withTitle(kit: Kit, title: string, body: LayoutFrame): LayoutFrame {
  if (title.trim() === "") return body
  const { box, layout, ...props } = body.props ?? {}
  return {
    type: "frame",
    name: body.name,
    props: {
      ...props,
      ...(box === undefined ? {} : { box }),
      layout: { mode: "column", gap: "{gap.group}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
    },
    children: [
      kit.part("header", { name: "Title", text: title, size: "small" }),
      {
        ...body,
        name: "Contents",
        props: { ...(layout === undefined ? {} : { layout }), sizing: { w: "fill", h: "hug" } },
      },
    ],
  }
}

export type ExhibitText = {
  readonly title: string
  readonly subtitle: string
  readonly source?: string
  readonly sourceBeforeNote?: true
}

export function chartFrame(
  name: string,
  width: `{${string}}`,
  exhibit: ExhibitText,
  plot: LayoutFrame,
  kit: Kit,
  note = "",
  key?: Child,
): LayoutFrame {
  const source = () => sourceLine(kit, exhibit.source)
  const notes = () =>
    note === "" ? [] : [kit.part("note", { name: "Note", text: note, emphasis: "muted", size: "small" })]
  return {
    type: "frame",
    name,
    props: {
      box: {
        x: "{layout.margin.side}",
        y: "{layout.region.body.y}",
        w: width,
        h: "{layout.region.body.h}",
        rotation: 0,
        flipH: false,
        flipV: false,
      },
      sizing: { w: "fixed", h: "fixed" },
      layout: { mode: "column", gap: "{gap.group}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
    },
    children: [
      chartHeader(exhibit, kit),
      ...(key === undefined ? [] : [key]),
      plot,
      ...(exhibit.sourceBeforeNote ? [...source(), ...notes()] : [...notes(), ...source()]),
    ],
  }
}
