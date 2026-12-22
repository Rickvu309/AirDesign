import {
  advise,
  BlockPropertyError,
  choice,
  filled,
  keysOf,
  list,
  names,
  reference,
  text,
  level,
  type Property,
  counts,
} from "../../../tree/index.js"
import type { Child } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { chartHeader, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { fitTableWidth, gridOf, none, ruledRows, shared, stacked } from "../../../families/tables/index.js"
import { sourceLine, sourceProperty } from "../../../families/charts/index.js"

const rules = counts({ lines: 12, linesListed: 40, periods: 6, periodsListed: 12, standardPeriods: 4, precision: 8 })
const minimum = { w: "{sizing.financialTable.minimum.w}", h: "{sizing.financialTable.minimum.h}" } as const
const advice = "Split a longer statement after a subtotal and repeat the period headers."
const roles = choice(["line", "detail", "subtotal"], "line")
const words = filled("")
const values = list(reference(null), [], rules.periodsListed)
const band = "{space.050}"
const box = {
  x: 0,
  y: 0,
  w: "{layout.region.body.w}",
  h: "{sizing.financialTable.minimum.h}",
  rotation: 0,
  flipH: false,
  flipV: false,
} as const

type Line = {
  readonly label: string
  readonly role: (typeof roles)["default"]
  readonly values: readonly (number | null)[]
  readonly unit?: string
}

const line: Property<Line> = {
  type: '{ label, role: "line", "detail" or "subtotal", values: one number per period or null when unavailable, unit?: per-line unit for an exception }',
  default: { label: "", role: "line", values: [] },
  accepts(value): value is Line {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false
    if (!("label" in value) || !("role" in value) || !("values" in value)) return false
    return (
      Object.keys(value).every((key) => key === "label" || key === "role" || key === "values" || key === "unit") &&
      words.accepts(value.label) &&
      roles.accepts(value.role) &&
      values.accepts(value.values) &&
      (!("unit" in value) || words.accepts(value.unit))
    )
  },
}

function lineLabel({ label, role, unit }: Line, key: string, kit: Kit): Child {
  const said = kit.part("label", {
    name: `Line: ${key}`,
    treatment: "table stub",
    text: unit === undefined ? label : `${label} (${unit})`,
    weight: role === "subtotal" ? "bold" : "regular",
  })
  return role === "detail"
    ? {
        type: "frame",
        name: `Detail: ${key}`,
        props: { sizing: { w: "fill", h: "hug" }, layout: { ...stacked, padding: { ...none, l: "{space.400}" } } },
        children: [said],
      }
    : said
}

export const financialTable = defineBlock({
  name: "financial-table",
  evidence: ["Exact figures, budgets or capacity by period"],
  purpose: "Read exact financial figures by period in statement order.",
  guidance:
    "Give comparable periods and one currency and scale. List statement lines in order, with subtotals below their components. Mark details for indentation and give any row with an exceptional unit its own label. Deductions entered as negative numbers print in brackets. Use null when unavailable. Use up to four periods on 4:3 or six on 16:9.",
  layout: "grid",
  minimum: ({ periods }, _form, kit) => {
    if (periods.length === rules.periods) return { ...minimum, w: "{sizing.financialTable.minimum.sixPeriods.w}" }
    if (periods.length > rules.periods) {
      const most = kit.number("{sizing.financialTable.minimum.sixPeriods.w}")
      const each = most - kit.number("{sizing.financialTable.minimum.fivePeriods.w}")
      return { ...minimum, w: most + (periods.length - rules.periods) * each }
    }
    return periods.length > rules.standardPeriods
      ? { ...minimum, w: "{sizing.financialTable.minimum.fivePeriods.w}" }
      : minimum
  },
  props: {
    title: text("Operating profit nearly doubled in two years", titleMeaning),
    subtitle: text("Northwind Tools plc, income statement, actual, fiscal years to 31 March", subtitleMeaning),
    units: filled("USD millions", "currency and scale shared by the figures, such as USD millions"),
    periods: names(
      ["FY23", "FY24", "FY25"],
      { min: 1, max: rules.periodsListed },
      `comparable period headers in statement order, up to ${String(rules.periods)} reading best. ${advice}`,
    ),
    decimals: level(1, rules.precision),
    lines: list(
      line,
      [
        { label: "Net sales", role: "line", values: [51.5, 56.4, 61.2] },
        { label: "Cost of sales", role: "detail", values: [-24.6, -26.1, -26.8] },
        { label: "Gross profit", role: "subtotal", values: [26.9, 30.3, 34.4] },
        { label: "Selling and administration", role: "detail", values: [-15.8, -17, -18.4] },
        { label: "Research and development", role: "detail", values: [-7.2, -7.9, -8.4] },
        { label: "Operating profit", role: "subtotal", values: [3.9, 5.4, 7.6] },
        { label: "Income tax", role: "detail", values: [-1, -1.3, -1.8] },
        { label: "Net income", role: "subtotal", values: [2.9, 4.1, 5.8] },
      ],
      rules.linesListed,
      `a list of statement lines, up to ${String(rules.lines)} reading best, each ${line.type}. ${advice}`,
    ),
    source: sourceProperty,
  },
  variants: [],
  advice,
  fit: (laid) => fitTableWidth(laid, advice),
  build: ({ source, title, subtitle, units, periods, decimals, lines }, kit) => {
    if (lines.length === 0) throw new BlockPropertyError("lines", "Financial table: give at least one statement line.")
    if (periods.length > rules.periods)
      advise(
        "periods",
        "block-count",
        `${String(periods.length)} periods are more than the ${String(rules.periods)} a statement reads well with. Keep the periods the title compares, or split them across two tables with the same lines.`,
      )
    if (lines.length > rules.lines)
      advise(
        "lines",
        "block-count",
        `${String(lines.length)} lines are more than the ${String(rules.lines)} a statement reads well with. Split it after a subtotal and repeat the period headers.`,
      )
    const keys = keysOf(
      lines.map(({ label }) => label),
      undefined,
      ["Header"],
    )
    const headers = keysOf(periods, undefined, ["Units"])
    const numeric = new Intl.NumberFormat("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    const amount = (value: number | null) => {
      if (value === null) return "n/a"
      const shown = numeric.format(Math.abs(value))
      if (Number(shown.replaceAll(",", "")) !== Math.abs(value))
        throw new BlockPropertyError(
          "decimals",
          "Financial table: increase decimals to preserve the precision of the figures.",
        )
      return value < 0 ? `(${shown})` : shown
    }
    const bracketed = periods.map((_, col) => lines.some(({ values }) => (values[col] ?? 0) < 0))
    const closingBracket = kit.labelSize(")", "body2").w
    const valueOf = (value: number | null, col: number, key: string, bold: boolean): Child => {
      const name = `${periods[col]!}: ${key}`
      const figure = kit.part("value-label", {
        name,
        treatment: "table",
        figures: "tabular",
        text: amount(value),
        align: "right",
        weight: bold ? "bold" : "regular",
        emphasis: value === null ? "muted" : "default",
      })
      const trailing = bracketed[col] && (value === null || value >= 0) ? closingBracket : 0
      return {
        type: "frame",
        name: `Amount: ${name}`,
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: { ...stacked, padding: { ...none, r: trailing } },
        },
        children: [figure],
      }
    }
    const body = lines.map((line, at) => {
      if (line.values.length !== periods.length)
        throw new BlockPropertyError(
          "lines",
          `Financial table: give ${JSON.stringify(line.label)} one value per period. Use null when a value is unavailable.`,
        )
      const key = keys[at]!
      return [
        lineLabel(line, key, kit),
        ...line.values.map((value, col) => valueOf(value, col, key, line.role === "subtotal")),
      ]
    })
    const labelShare = kit.number("{layout.region.financialTable.labelShare}")
    const labelFr = (periods.length * labelShare) / (1 - labelShare)
    return {
      type: "frame",
      name: "Financial table",
      props: { box, sizing: { w: "fixed", h: "hug" }, layout: { ...stacked, gap: "{space.100}" } },
      children: [
        chartHeader({ title, subtitle }, kit),
        {
          type: "frame",
          name: "Statement",
          props: { sizing: { w: "fill", h: "hug" }, layout: stacked },
          children: ruledRows(kit, {
            header: [units, ...periods].map((text, at) =>
              kit.part("cell", {
                name: `Header: ${headers[at - 1] ?? "Units"}`,
                text,
                role: "head",
                align: at === 0 ? "start" : "end",
              }),
            ),
            body,
            rowNames: keys,
            tableRules: true,
            total: lines.at(-1)?.role === "subtotal",
            grid: gridOf(shared([labelFr, ...periods.map(() => 1)]), "{space.200}", (kind) => ({
              ...none,
              t: kind === "head" ? 0 : "{space.025}",
              b: band,
            })),
          }),
        },
        ...(lines.some(({ values }) => values.includes(null))
          ? [
              kit.part("label", {
                name: "Unavailable amounts",
                text: "n/a = not available. A subtotal with no reported value shows n/a.",
                size: "caption",
                emphasis: "muted",
              }),
            ]
          : []),
        ...sourceLine(kit, source),
      ],
    }
  },
})
