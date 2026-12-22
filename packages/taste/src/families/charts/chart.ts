import {
  BlockPropertyError,
  choice,
  type Emphasis,
  focusIn,
  type Row,
  keysOf,
  counts,
  quote,
} from "../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, noPadding } from "../../tree/index.js"
import { decimalPlaces, fixedFacts } from "../../tree/index.js"
import type { Ticks } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { sourceLine } from "./source-line.js"

export const plotLabelHeight = (kit: Kit) =>
  kit.number("{layout.region.body.h}") * kit.number("{layout.region.chart.labelPlotShare}")

export const order = (fallback: "ranked" | "given") => choice(["ranked", "given"], fallback)
export const titleMeaning = 'text in bold stating the finding, or "" if the slide title already does'
export const subtitleMeaning = "text naming the measure, scope, period and unit"
export const focusMeaning = 'text matching the row the title is about, or "" to paint every row in the accent'
export const suffixMeaning = "text after every value, such as %"
export const noteMeaning =
  'text under the chart saying why a period has no value, such as "2020: no survey"; give it when a value is null'

const rules = counts({ periodNames: 12, printedDigits: 3, fullCountLimit: 10_000, thousand: 1000, thousandDigits: 3 })

export const lastOf = (values: readonly (number | null)[]) => values.findLastIndex((value) => value !== null)

function namedPeriods(count: number): ReadonlySet<number> {
  const every = Math.ceil(count / rules.periodNames)
  const last = count - 1
  const named = Array.from({ length: count }, (_, i) => i).filter(
    (i) => i === last || (i % every === 0 && last - i >= every),
  )
  return new Set(named)
}

export const axisTicks = (ticks: Ticks, zoomed = false) =>
  ticks.at.map((at, i) => ({
    at,
    text: ticks.printed[i]!,
    name: `${zoomed ? "Zoomed tick" : "Tick"} ${String(i + 1)}`,
    gridlineName: `${zoomed ? "Zoomed gridline" : "Gridline"} ${String(i + 1)}`,
  }))

export const chartValueAxis = (ticks: Ticks, kit: Kit, floor?: number, gridlines: "nonzero" | "none" = "nonzero") =>
  kit.part("value-axis", {
    ticks: axisTicks(ticks, floor !== undefined).map((tick) =>
      tick.at === floor || gridlines === "none" ? { ...tick, gridline: false } : tick,
    ),
    gridlines,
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
  return { scale: { kind: "linear", min, max: max > min ? max : min + 1 } as const }
}

const minus = "−"
export const digitsOf = (values: readonly (number | null)[]) =>
  Math.max(0, ...values.map((value) => (value === null ? 0 : decimalPlaces(value))))

export const shown = (value: number, digits: number, suffix: string) =>
  `${value < 0 ? minus : ""}${Math.abs(value).toFixed(digits)}${suffix}`

const conciseFigures = new Intl.NumberFormat("en", {
  maximumSignificantDigits: rules.printedDigits,
  notation: "compact",
})

export const conciseValue = (value: number, suffix = "") =>
  `${value < 0 ? minus : ""}${conciseFigures.format(Math.abs(value))}${suffix}`

const thousands = ["", "K", "M", "B", "T"] as const

export function seriesFigures(values: readonly number[], digits: number, suffix: string): (value: number) => string {
  const largest = Math.max(0, ...values.map(Math.abs))
  const step = Math.min(thousands.length - 1, Math.max(0, Math.floor(Math.log10(largest || 1) / rules.thousandDigits)))
  const scale = rules.thousand ** step
  const figures = grouped(
    step === 0 ? digits : Math.max(0, rules.printedDigits - 1 - Math.floor(Math.log10(largest / scale))),
  )
  return (value) => `${value < 0 ? minus : ""}${figures.format(Math.abs(value) / scale)}${thousands[step]}${suffix}`
}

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

const grouped = (digits: number) =>
  new Intl.NumberFormat("en", { minimumFractionDigits: digits, maximumFractionDigits: digits })

export function printed(rows: readonly Row[], suffix: string, missing = "No data"): readonly string[] {
  const digits = digitsOf(rows.map(([, value]) => value))
  const format = grouped(digits)
  return rows.map(([, value]) =>
    value === null ? missing : `${value < 0 ? minus : ""}${format.format(Math.abs(value))}${suffix}`,
  )
}

const litFocus = (rows: readonly Row[], focus: string | null, auto: "first" | "last" | "largest"): string => {
  if (focus !== null) return focus
  const valued = rows.filter(([name, value]) => value !== null && name !== "Other")
  if (valued.length === 0) return ""
  if (auto === "first") return valued[0]![0]
  if (auto === "last") return valued.at(-1)![0]
  return valued.reduce((best, each) => (each[1]! > best[1]! ? each : best))[0]
}

export function lit(
  block: string,
  rows: readonly Row[],
  given: string | null,
  auto: "first" | "last" | "largest" = "last",
) {
  const focus = litFocus(rows, given, auto)
  focusIn(
    block,
    focus,
    rows.map(([name]) => name),
  )
  return {
    focus,
    mark: (name: string): Emphasis => (focus === "" ? "default" : name === focus ? "emphasised" : "muted"),
    value: ([name, value]: Row): Emphasis => (name === focus ? "emphasised" : value === null ? "muted" : "default"),
  }
}

export function chartHeader(header: { readonly title: string; readonly subtitle: string }, kit: Kit): LayoutFrame {
  return columnFrame("Header", { sizing: { w: "fill", h: "hug" } }, [
    ...(header.title === "" ? [] : [kit.part("header", { name: "Title", text: header.title, size: "small" })]),
    ...(header.subtitle === "" ? [] : [kit.part("caption", { name: "Subtitle", text: header.subtitle })]),
  ])
}

export function withTitle(
  kit: Kit,
  title: string,
  body: LayoutFrame,
  size: "small" | "regular" = "small",
): LayoutFrame {
  if (title.trim() === "") return body
  const { box, layout, ...props } = body.props ?? {}
  return {
    type: "frame",
    name: body.name,
    props: {
      ...props,
      ...(box === undefined ? {} : { box }),
      layout: { mode: "column", gap: "{gap.group}", padding: noPadding, align: "top-left" },
    },
    children: [
      kit.part("header", { name: "Title", text: title, size }),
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
  return columnFrame(
    name,
    {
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
      gap: "{gap.group}",
    },
    [
      chartHeader(exhibit, kit),
      ...(key === undefined ? [] : [key]),
      plot,
      ...(exhibit.sourceBeforeNote ? [...source(), ...notes()] : [...notes(), ...source()]),
    ],
  )
}

export const changeMeaning =
  'words for the change the title claims, printed on a bracket over the chart from the first bar to the last with the figure the data give, such as "Growth" or "CAGR"; a figure you write must match the data; "" for none'

type Change = {
  readonly block: string
  readonly words: string
  readonly from: number
  readonly to: number
  readonly intervals?: number
  readonly suffix: string
}

const percentOf = (value: number, sign: string) => {
  const whole = Math.round(Math.abs(value))
  return `${whole === 0 ? "" : value < 0 ? minus : sign}${String(whole)}%`
}
const claimedFigures = /(?<![\p{L}\p{N}.,])([+−-]?)([$€£¥]?)(\d[\d,]*(?:\.\d+)?)\s*(%|pts?|points?|pp)?/giu
const yearlyBefore = /cagr|annual|yearly|per year/iu
const yearlyAfter = /^\s*(?:a year|per year|\/\s?yr|p\.\s?a\.|annually|yearly|cagr)/iu

function changeText({ block, words, from, to, intervals, suffix }: Change): string {
  const said = words.trim()
  const points = suffix.trim() === "%"
  const relative = from > 0 && to >= 0 ? ((to - from) * fixedFacts.percentPerWhole) / from : undefined
  const yearly =
    intervals !== undefined && intervals >= 1 && from > 0 && to > 0
      ? ((to / from) ** (1 / intervals) - 1) * fixedFacts.percentPerWhole
      : undefined
  const digits = digitsOf([from, to])
  const figure = (value: number, unit: string) =>
    `${value < 0 ? minus : ""}${grouped(digits).format(Math.abs(value))}${unit}`
  const step = to - from
  const difference = `${step < 0 ? "" : "+"}${figure(step, points ? " pts" : suffix)}`
  const total = points || relative === undefined ? difference : percentOf(relative, "+")
  const rate = yearly === undefined ? undefined : `CAGR ${percentOf(yearly, "")}`
  const noRate =
    intervals === undefined ? `no CAGR on a ${block}` : "no CAGR, which needs values above zero at both ends"
  const refused = () =>
    new BlockPropertyError(
      "change",
      `${block}: change says ${quote(said)} but the data run from ${figure(from, suffix)} to ${figure(to, suffix)}: ${[total, ...(rate !== undefined ? [rate] : yearlyBefore.test(said) ? [noRate] : [])].join(", ")}; give one of those, words alone, or ""`,
    )
  const claims = [...said.matchAll(claimedFigures)].filter(
    ([, given, currency, , unit]) => given !== "" || currency !== "" || unit !== undefined,
  )
  if (claims.length === 0) {
    if (!yearlyBefore.test(said)) return `${said} ${total}`
    if (yearly === undefined) throw refused()
    return `${said} ${percentOf(yearly, "")}`
  }
  claims.forEach((claim, at) => {
    const [whole, given = "", , number = "", unit = ""] = claim
    const value = Number(number.replace(/,/gu, "")) * (given === "-" || given === minus ? -1 : 1)
    const places = number.split(".")[1]?.length ?? 0
    const near = (target: number | undefined) =>
      target !== undefined &&
      Math.abs((given === "" ? Math.abs(value) : value) - (given === "" ? Math.abs(target) : target)) <=
        fixedFacts.decimalBase ** -places / 2 + Number.EPSILON
    const start = claim.index
    const before = said.slice(at === 0 ? 0 : claims[at - 1]!.index + claims[at - 1]![0].length, start)
    const perYear = yearlyBefore.test(before) || yearlyAfter.test(said.slice(start + whole.length))
    const matches = unit === "%" ? near(perYear ? yearly : relative) : unit === "" ? near(step) : points && near(step)
    if (!matches) throw refused()
  })
  return said
}

export function changeBracket(kit: Kit, change: Change, last: number, top: number): readonly Child[] {
  if (change.words.trim() === "") return []
  if (last < 1 || change.intervals === 0)
    throw new BlockPropertyError(
      "change",
      `${change.block}: the change bracket needs two columns or more; give "" here`,
    )
  const label = changeText(change)
  const gap = kit.number("{part.value-label.gap}")
  const clear = kit.labelSize("Ag").h + gap * 2
  const rise = clear + kit.number("{part.bracket.width}")
  return [
    kit.part(
      "bracket",
      { name: "Change bracket", orientation: "horizontal" },
      { plot: { x: [0, last], y: top, align: "bottom-center", offset: { y: -clear } } },
    ),
    kit.part(
      "value-label",
      { name: "Change", text: label, emphasis: "emphasised", side: "none" },
      {
        plot: { x: last / 2, y: top, align: "bottom-center", offset: { y: -rise - gap } },
        sizing: { w: "hug", h: "hug" },
      },
    ),
  ]
}

const roundingNote = "Shares are rounded to the nearest percentage point."

export function roundedNote(stacks: readonly (readonly number[])[]): string {
  const off = stacks.some((stack) => {
    const total = stack.reduce((sum, value) => sum + value, 0)
    if (total <= 0) return false
    const printed = stack.reduce((sum, value) => sum + Math.round((value / total) * fixedFacts.percentPerWhole), 0)
    return printed !== fixedFacts.percentPerWhole
  })
  return off ? roundingNote : ""
}
