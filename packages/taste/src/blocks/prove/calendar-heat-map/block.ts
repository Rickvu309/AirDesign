import { advise, BlockPropertyError, filled, series, text, counts } from "../../../tree/index.js"
import { number } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { type LayoutFrame, rowFrame, gridFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { rampFill } from "../../../tree/index.js"
import { chartHeader, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { heatScale, type HeatScale } from "../../../families/plots/index.js"
import { none, stacked } from "../../../families/tables/index.js"
import { sourceLine, sourceProperty } from "../../../families/charts/index.js"

const rules = {
  days: fixedFacts.daysPerWeek,
  ...counts({ weeks: 53, strips: 2, listed: 4 }),
  dayMillis: fixedFacts.millisecondsPerDay,
  precision: fixedFacts.calendarSampleFractionDigits,
  dateLength: fixedFacts.isoDateLength,
}
const advice = "Split the years across slides with a common key, or use heat map rows for weekly or monthly totals."
const monthName = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" })
const dateName = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
const gap = "{space.025}"
const looks = {
  compact: {
    dayWidth: "{sizing.calendarHeatMap.day.w}",
    gridHeight: "{sizing.calendarHeatMap.grid.h}",
    gutter: "{sizing.calendarHeatMap.gutter}",
    weekdays: [
      "{layout.region.calendarHeatMap.sun.y}",
      "{layout.region.calendarHeatMap.wed.y}",
      "{layout.region.calendarHeatMap.sat.y}",
    ],
  },
  regular: {
    dayWidth: "{sizing.calendarHeatMap.regular.day.w}",
    gridHeight: "{sizing.calendarHeatMap.regular.grid.h}",
    gutter: "{sizing.calendarHeatMap.regular.gutter}",
    weekdays: [
      "{layout.region.calendarHeatMap.regular.sun.y}",
      "{layout.region.calendarHeatMap.regular.wed.y}",
      "{layout.region.calendarHeatMap.regular.sat.y}",
    ],
  },
} as const
type Look = (typeof looks)[keyof typeof looks]
const extrema = [
  { marker: "low", label: "Low", symbol: "↓" },
  { marker: "high", label: "High", symbol: "↑" },
] as const
const columns = [{ fr: 1 }]
const dayRows = Array.from({ length: rules.days }, () => ({ fr: 1 }))
const weekdays = ["Sun", "Wed", "Sat"]

const box = { x: 0, y: 0, rotation: 0, flipH: false, flipV: false } as const

function daysOf(year: string) {
  if (!/^[1-9]\d{3}$/u.test(year))
    throw new BlockPropertyError("years", "Calendar heat map: name each strip with a four-digit year, such as 2025.")
  const start = Date.parse(`${year}-01-01T00:00:00Z`)
  const count = (Date.UTC(Number(year) + 1, 0, 1) - start) / rules.dayMillis
  return Array.from({ length: count }, (_, at) => new Date(start + at * rules.dayMillis))
}

const sample = counts({
  base: 16,
  weekend: 22,
  summer: 39,
  seasonalCycle: 13,
  variation: 29,
  busyYear: 8,
  missingFrom: 113,
  missingTo: 117,
})
const dailyCycle = number(3.91, "sample rental cycle in radians per day").default
const rentals = (year: string) =>
  daysOf(year).map((day, at) => {
    if (year === "2024" && at === 0) return 0
    if (year === "2024" && at >= sample.missingFrom && at <= sample.missingTo) return null
    const warm = Math.sin((Math.PI * (day.getUTCMonth() + 1)) / sample.seasonalCycle) ** 2
    const weekend = day.getUTCDay() === 0 || day.getUTCDay() === rules.days - 1
    return Math.max(
      0,
      Math.round(
        sample.base +
          warm * sample.summer +
          (weekend ? sample.weekend : 0) +
          (year === "2025" ? sample.busyYear : 0) +
          (Math.sin(at * dailyCycle) * sample.variation) / 2,
      ),
    )
  })

const firstYear = ["2024", rentals("2024")] as const
export const pairedCalendarSample = {
  years: [firstYear, ["2025", rentals("2025")]],
  subtitle: "Daily bike rentals, Riverside station, 2024 and 2025",
} as const

function strip(
  year: string,
  days: readonly Date[],
  values: readonly (number | null)[],
  scale: HeatScale,
  marks: ReadonlyMap<number, (typeof extrema)[number]["marker"]>,
  kit: Kit,
  { dayWidth, gridHeight, gutter, weekdays: labelOffsets }: Look,
): LayoutFrame {
  const offset = days[0]!.getUTCDay()
  const weekOf = (at: number) => Math.floor((at + offset) / rules.days)
  const starts = days.flatMap((day, at) =>
    day.getUTCDate() === 1 ? [{ month: monthName.format(day), week: weekOf(at) }] : [],
  )
  const span = Math.max(rules.weeks, weekOf(days.length - 1) + 1)
  const weeks = Array.from({ length: span }, (_, week): LayoutFrame =>
    gridFrame(
      `Week: ${year}, ${String(week + 1)}`,
      {
        box: { ...box, w: dayWidth, h: gridHeight },
        sizing: { w: "fixed", h: "fixed" },
        columns,
        rows: dayRows,
        gap,
        padding: none,
      },
      days.slice(Math.max(0, week * rules.days - offset), (week + 1) * rules.days - offset).map((day) => {
        const at = (day.getTime() - days[0]!.getTime()) / rules.dayMillis
        const value = values[at] ?? null
        const marker = marks.get(day.getTime())
        return kit.part(
          "heat-cell",
          {
            name: `Day: ${day.toISOString().slice(0, rules.dateLength)}`,
            fill: value === null ? "empty" : rampFill(scale.ramp, scale.stepOf(value)),
            ...(marker === undefined ? {} : { marker }),
          },
          { cell: { row: day.getUTCDay(), col: 0 } },
        )
      }),
    ),
  )
  const across = { mode: "row", gap, padding: none, align: "top-left" } as const
  const grid: LayoutFrame = {
    type: "frame",
    name: `Days: ${year}`,
    props: { sizing: { w: "hug", h: "hug" }, layout: across },
    children: starts.map(({ month, week }, at) => ({
      type: "frame",
      name: `Month: ${year} ${month}`,
      props: { sizing: { w: "hug", h: "hug" }, layout: stacked },
      children: [
        kit.part("label", { name: `Month label: ${year} ${month}`, text: month, size: "caption", emphasis: "muted" }),
        {
          type: "frame",
          name: `Weeks: ${year} ${month}`,
          props: { sizing: { w: "hug", h: "hug" }, layout: across },
          children: weeks.slice(week, starts[at + 1]?.week ?? span),
        },
      ],
    })),
  }
  return rowFrame(`Year: ${year}`, { sizing: { w: "fill", h: "hug" }, gap: "{space.150}", padding: none }, [
    {
      type: "frame",
      name: `Weekday gutter: ${year}`,
      props: { box: { ...box, w: gutter, h: 0 }, sizing: { w: "fixed", h: "hug" }, layout: stacked },
      children: [
        kit.part("label", { name: `Year label: ${year}`, text: `**${year}**`, size: "caption" }),
        {
          type: "frame",
          name: `Weekday order: ${year}`,
          props: { box: { ...box, w: gutter, h: gridHeight }, sizing: { w: "fixed", h: "fixed" }, layout: stacked },
          children: weekdays.map((day, at) =>
            kit.part(
              "label",
              { name: `Weekday: ${year} ${day}`, text: day, size: "caption", emphasis: "muted" },
              {
                box: { ...box, y: labelOffsets[at]!, w: gutter, h: 0 },
                absolute: true,
                sizing: { w: "fixed", h: "hug" },
              },
            ),
          ),
        },
      ],
    },
    grid,
  ])
}

const single = "{sizing.calendarHeatMap.single.h}"
const paired = "{sizing.calendarHeatMap.paired.h}"
const stripsHeight = (strips: number, kit: Kit) =>
  strips === 1
    ? single
    : strips === rules.strips
      ? paired
      : kit.number(paired) + (strips - rules.strips) * (kit.number(paired) - kit.number(single))

export const calendarHeatMap = defineBlock({
  name: "calendar-heat-map",
  evidence: ["Daily observations with weekday or seasonal patterns", "Events or observations by day"],
  purpose: "See weekday and seasonal patterns in daily observations.",
  guidance:
    "Give one or two calendar years, each with one number per day starting January 1. Use null for a day with no record. Both years use one scale. For a two-date comparison, use table.",
  layout: "grid",
  minimum: ({ years }, form, kit) => ({
    w: form === "regular" ? "{sizing.calendarHeatMap.minimum.regular.w}" : "{sizing.calendarHeatMap.minimum.compact.w}",
    h: stripsHeight(years.length, kit),
  }),
  props: {
    title: text("Bike rentals peak on summer weekends", titleMeaning),
    subtitle: filled("Daily bike rentals, Riverside station, 2024", subtitleMeaning),
    unit: filled("rentals a day", "unit of the daily readings in the key"),
    years: series(
      [firstYear],
      { min: 1, max: rules.listed },
      `a list of up to ${String(rules.listed)} [year, daily values] strips, one or two reading best. ${advice}`,
    ),
    source: sourceProperty,
  },
  variants: [],
  forms: ["regular", "compact"],
  advice,
  build: ({ source, title, subtitle, unit, years }, kit, form) => {
    if (years.length > rules.strips)
      advise(
        "years",
        "block-count",
        `${String(years.length)} years are more than the ${String(rules.strips)} a calendar heat map reads well with. ${advice}`,
      )
    const strips = years
      .toSorted(([a], [b]) => a.localeCompare(b))
      .map(([year, values]) => {
        const days = daysOf(year)
        if (days.length !== values.length)
          throw new BlockPropertyError(
            "years",
            `Calendar heat map: give ${year} one value per day from January 1, ${String(days.length)} values. Use null for a day with no record.`,
          )
        return { year, days, values }
      })
    const observed = years.flatMap(([, values]) => values.filter((value) => value !== null))
    if (observed.length === 0)
      throw new BlockPropertyError("years", "Calendar heat map: give at least one recorded value to set the key.")
    const digits = rules.precision
    const scale = heatScale(observed, null, digits)
    const format = new Intl.NumberFormat("en-US", { maximumFractionDigits: digits })
    const [low = 0] = scale.ranges[0] ?? []
    const [, high = 0] = scale.ranges.at(-1) ?? []
    const minimum = Math.min(...observed)
    const maximum = Math.max(...observed)
    const extremes =
      minimum === maximum
        ? []
        : extrema.map((extreme) => {
            const value = extreme.marker === "low" ? minimum : maximum
            const strip = strips.find(({ values }) => values.includes(value))!
            return { ...extreme, value, day: strip.days[strip.values.indexOf(value)]! }
          })
    const marks = new Map(extremes.map(({ day, marker }) => [day.getTime(), marker]))
    const notes = [
      ...(extremes.length === 0
        ? []
        : [
            kit.part("label", {
              name: "Low and high",
              text: extremes
                .map(
                  ({ value, label, day, symbol }) =>
                    `${symbol} ${label} ${format.format(value)} on ${dateName.format(day)}`,
                )
                .join("; "),
              size: "caption",
            }),
          ]),
      ...sourceLine(kit, source),
    ]
    const key = rowFrame("Calendar key", { sizing: { w: "hug", h: "hug" }, gap: "{space.400}", align: "top-left" }, [
      rowFrame("Scale with unit", { sizing: { w: "hug", h: "hug" }, gap: "{gap.related}", align: "top-left" }, [
        kit.part("color-scale", { low: format.format(low), high: format.format(high) }),
        kit.part("label", { name: "Key unit", text: unit, size: "caption", fit: "hug" }),
      ]),
      kit.part(
        "legend",
        {
          name: "Missing data key",
          kind: "sequential",
          sampleSize: "cell",
          entries: [
            {
              part: "heat-cell",
              words: "No record",
              labelEmphasis: "muted",
              sample: "No record swatch",
              props: { fill: "empty" },
            },
          ],
        },
        { sizing: { w: "hug", h: "hug" } },
      ),
    ])
    return {
      type: "frame",
      name: "Calendar heat map",
      props: {
        box: {
          ...box,
          w: "{layout.region.body.w}",
          h: stripsHeight(years.length, kit),
        },
        sizing: { w: "fixed", h: "hug", ...(form === "regular" ? { minW: "{layout.region.body.w}" } : {}) },
        layout: { ...stacked, gap: "{space.150}" },
      },
      children: [
        chartHeader({ title, subtitle }, kit),
        ...strips.map(({ year, days, values }) => strip(year, days, values, scale, marks, kit, looks[form])),
        notes.length === 0
          ? key
          : gridFrame(
              "Calendar footer",
              {
                sizing: { w: "fill", h: "hug" },
                columns: [{ fr: 1 }, "hug"],
                rows: ["hug"],
                gap: "{gap.group}",
                padding: none,
              },
              [
                { ...key, props: { ...key.props, cell: { row: 0, col: 1 } } },
                {
                  type: "frame",
                  name: "Calendar notes",
                  props: {
                    layout: stacked,
                    sizing: { w: "fill", h: "hug" },
                    cell: { row: 0, col: 0 },
                  },
                  children: notes,
                },
              ],
            ),
      ],
    }
  },
})
