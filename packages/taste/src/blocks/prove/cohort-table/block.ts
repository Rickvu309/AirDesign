import {
  advise,
  BlockPropertyError,
  filled,
  list,
  reference,
  text,
  whole,
  type Property,
  counts,
} from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { type Child, columnFrame, type LayoutFrame, originBox, rowFrame } from "../../../tree/index.js"
import { rampFill } from "../../../tree/index.js"
import { digitsOf, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { heatReading } from "../../../families/tables/index.js"
import { heatScale } from "../../../families/plots/index.js"
import { monthOf } from "../../../families/time/index.js"
import { fitTableWidth, ruledGrid, stacked, type RuledRow } from "../../../families/tables/index.js"

const rules = {
  ...counts({ rows: 8, months: 12, standardMonths: 9, listed: 22, mostSize: 999_999 }),
  percent: fixedFacts.percentPerWhole,
  digits: fixedFacts.cohortRateFractionDigits,
}
const minimum = { w: "{sizing.cohortTable.minimum.w}", h: "{sizing.cohortTable.minimum.h}" } as const
const advice = "Group cohorts by quarter or split the table across slides with the same elapsed periods."
const blockName = "cohort-table"
const missing = "n/a"
const firstPaid = "First paid"
const values = list(reference(null), [], rules.listed)
const date = filled("")
const count = whole(1, rules.mostSize)

type Cohort = { readonly start: string; readonly size: number; readonly rates: readonly (number | null)[] }

const cohort: Property<Cohort> = {
  type: "{ start: YYYY-MM, size: positive count, rates: one percentage per elapsed month, null for a missing reading }",
  default: { start: "", size: 1, rates: [] },
  accepts(value): value is Cohort {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false
    if (!("start" in value) || !("size" in value) || !("rates" in value)) return false
    return (
      Object.keys(value).every((key) => key === "start" || key === "size" || key === "rates") &&
      date.accepts(value.start) &&
      count.accepts(value.size) &&
      value.size > 0 &&
      values.accepts(value.rates)
    )
  },
}

const box = { x: 0, y: 0, rotation: 0, flipH: false, flipV: false } as const
const scale = heatScale([0, rules.percent - 1], null, rules.digits)
const number = new Intl.NumberFormat("en-US")

function holder(
  name: string,
  row: number,
  col: number,
  width: `{${string}}`,
  children: readonly Child[],
  band: boolean,
): LayoutFrame {
  return {
    type: "frame",
    name,
    props: {
      box: { ...box, w: width, h: band ? "{sizing.cohortTable.row.h}" : 0 },
      sizing: { w: "fixed", h: band ? "fixed" : "hug" },
      cell: { row, col },
      layout: {
        ...stacked,
        align: "center-left",
        padding: { t: band ? 0 : "{space.025}", r: "{space.025}", b: "{space.025}", l: "{space.025}" },
      },
    },
    children,
  }
}

const columns = ["{sizing.cohortTable.start.w}", "{sizing.cohortTable.size.w}"] as const
const monthWidth = "{sizing.cohortTable.month.w}"

const tableWidthFor = (months: number, kit: Kit) =>
  kit.number(columns[0]!) + kit.number(columns[1]!) + months * kit.number(monthWidth)

export const cohortTable = defineBlock({
  name: "cohort-table",
  evidence: ["Cohort retention or time until an event", "A distribution, crossed categories or cohort retention"],
  purpose: "Compare retention by starting cohort and month since entry.",
  guidance:
    "Use one entry event and one retention definition for the whole table. Each cohort gives its start month, original size and a rate for each elapsed month, beginning the month after entry. Use null for a missing reading within an elapsed month. Leave future months out of the rate list. Use up to nine months on 4:3 or twelve on 16:9.",
  layout: "grid",
  minimum: ({ months }, _form, kit) =>
    months > rules.months
      ? {
          ...minimum,
          w: Math.max(kit.number("{sizing.cohortTable.minimum.moreMonths.w}"), tableWidthFor(months, kit)),
        }
      : months > rules.standardMonths
        ? { ...minimum, w: "{sizing.cohortTable.minimum.moreMonths.w}" }
        : minimum,
  props: {
    title: text("Subscribers still active at month 3 rose from 62% to 77%", titleMeaning),
    subtitle: text("", subtitleMeaning),
    entry: filled(firstPaid, "header naming the shared event that starts a cohort"),
    metric: filled("Subscribers still active", "what remains active, expressed as a share of the starting cohort"),
    through: filled("2025-09", "last completed measurement month as YYYY-MM"),
    months: {
      ...whole(8, rules.listed),
      type: `a whole number from 1 to ${String(rules.listed)}, up to ${String(rules.months)} reading best`,
    },
    cohorts: list(
      cohort,
      [
        { start: "2025-01", size: 428, rates: [79, 68, 62, 57, 52, 48, 46, 43] },
        { start: "2025-02", size: 451, rates: [81, 71, 64, 59, 55, 51, 48] },
        { start: "2025-03", size: 469, rates: [82, 72, 67, 63, 59, 55] },
        { start: "2025-04", size: 512, rates: [86, 77, 70, 66, 64] },
        { start: "2025-05", size: 536, rates: [88, 80, 74, 70] },
        { start: "2025-06", size: 584, rates: [89, 82, 77] },
      ],
      rules.listed,
      `a list of up to ${String(rules.listed)} cohorts, eight or fewer reading best, each ${cohort.type}. ${advice}`,
    ),
  },
  variants: [],
  advice,
  fit: (laid) => fitTableWidth(laid, advice),
  build: ({ title, subtitle, entry, metric, through, months, cohorts }, kit) => {
    if (cohorts.length === 0) throw new BlockPropertyError("cohorts", "Cohort table: give at least one cohort.")
    if (cohorts.length > rules.rows)
      advise(
        "cohorts",
        "block-count",
        `${String(cohorts.length)} cohorts are more than the ${String(rules.rows)} a cohort table reads well with. Group them by quarter or split the table across slides.`,
      )
    if (months > rules.months)
      advise(
        "months",
        "block-count",
        `${String(months)} months are more than the ${String(rules.months)} a cohort table reads well with. Show fewer elapsed months, or group them by quarter.`,
      )
    const last = monthOf(blockName, "through", through)
    const dated = cohorts
      .map((cohort) => ({ ...cohort, at: monthOf(blockName, "cohorts", cohort.start) }))
      .toSorted((a, b) => a.at - b.at)
    if (new Set(dated.map(({ at }) => at)).size !== dated.length)
      throw new BlockPropertyError(
        "cohorts",
        "Cohort table: combine cohorts that start in the same month or show them on separate slides.",
      )
    for (const { start, at, rates } of dated) {
      const elapsed = Math.min(months, last - at)
      if (elapsed < 0 || rates.length !== elapsed)
        throw new BlockPropertyError(
          "cohorts",
          `Cohort table: give ${start} one rate per elapsed month through ${through}, up to ${String(months)}. Use null for a missing reading and omit months that have yet to elapse.`,
        )
      if (rates.some((rate) => rate !== null && (rate < 0 || rate > rules.percent)))
        throw new BlockPropertyError(
          "cohorts",
          "Cohort table: use percentages between 0 and 100, with one starting denominator per cohort.",
        )
    }
    const digits = Math.min(rules.digits, digitsOf(dated.flatMap(({ rates }) => rates)))
    const headers = [entry, "Count", ...Array.from({ length: months }, (_, at) => `M${String(at + 1)}`)]
    const widths = headers.map((_, at) => columns[at] ?? monthWidth)
    const rows: readonly RuledRow[] = [
      {
        key: "Header",
        kind: "head",
        cells: (row) =>
          headers.map((text, col) =>
            holder(
              `Heading: ${String(col)}`,
              row,
              col,
              widths[col]!,
              [
                kit.part("label", {
                  name: `Column: ${String(col)}`,
                  text: `**${text}**`,
                  size: "caption",
                  emphasis: "muted",
                  align: col === 0 ? "left" : "center",
                }),
              ],
              false,
            ),
          ),
      },
      ...dated.map(({ start, size, rates }): RuledRow => ({
        key: start,
        kind: "body",
        cells: (row) => [
          holder(
            `Cohort: ${start}`,
            row,
            0,
            columns[0],
            [kit.part("label", { name: `Start: ${start}`, text: start.trim(), size: "caption" })],
            true,
          ),
          holder(
            `Size: ${start}`,
            row,
            1,
            columns[1],
            [
              kit.part("label", {
                name: `Starting count: ${start}`,
                text: number.format(size),
                size: "caption",
                align: "center",
              }),
            ],
            true,
          ),
          ...rates.map((rate, at) => {
            const key = `${start}, ${String(at + 1)}`
            return holder(
              `Month: ${key}`,
              row,
              at + columns.length,
              monthWidth,
              [
                heatReading(
                  kit,
                  rate === null ? `Missing: ${key}` : `Rate: ${key}`,
                  rate === null ? missing : `${rate.toFixed(digits)}%`,
                  rate === null ? "missing" : rampFill(scale.ramp, scale.stepOf(rate)),
                ),
              ],
              true,
            )
          }),
        ],
      })),
    ]
    const grid = ruledGrid(
      kit,
      "Cohorts",
      widths.map(() => "hug"),
      rows,
    )
    const unread = dated.some(({ rates }) => rates.includes(null))
    const when = entry === firstPaid ? "first payment" : "cohort start"
    const labels = [
      kit.part("label", { name: "Retention measure", text: metric, size: "caption" }),
      kit.part("label", {
        name: "Cohort timing",
        text: `M1 = first month after ${when}; blank = future${unread ? `; ${missing} = no reading` : ""}`,
        size: "caption",
        emphasis: "muted",
      }),
    ]
    const keyFor = (beside: boolean) =>
      rowFrame(
        "Retention key",
        { sizing: { w: beside ? "hug" : "fill", h: "hug" }, gap: "{space.400}", align: "top-left" },
        [
          kit.part("color-scale", { low: "0%", high: "100%" }),
          beside
            ? columnFrame(
                "Retention notes",
                { box: originBox("{sizing.cohortTable.notes.w}", 0), sizing: { w: "fixed", h: "hug" } },
                labels,
              )
            : columnFrame("Retention notes", { sizing: { w: "fill", h: "hug" } }, labels),
        ],
      )
    const table = { ...grid, props: { ...grid.props, sizing: { w: "hug" as const, h: "hug" as const } } }
    const tableWidth = tableWidthFor(months, kit)
    const beside =
      kit.number("{layout.region.body.w}") - tableWidth >=
      kit.number("{sizing.scale.w}") +
        kit.number("{space.400}") +
        kit.number("{sizing.cohortTable.notes.w}") +
        kit.number("{gap.group}")
    const figure = beside
      ? rowFrame(
          "Table and key",
          { sizing: { w: "fill", h: "hug" }, gap: "{gap.group}", align: "top-left", wrap: true },
          [table, keyFor(true)],
        )
      : columnFrame("Table and key", { sizing: { w: "fill", h: "hug" }, gap: "{gap.group}" }, [table, keyFor(false)])
    return {
      type: "frame",
      name: "Cohort table",
      props: {
        box: { ...box, w: "{layout.region.body.w}", h: "{sizing.cohortTable.minimum.h}" },
        sizing: { w: "fixed", h: "hug" },
        layout: { ...stacked, gap: "{space.050}" },
      },
      children: [
        ...(title === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "smaller" })]),
        ...(subtitle === "" ? [] : [kit.part("caption", { name: "Subtitle", text: subtitle })]),
        figure,
      ],
    }
  },
})
