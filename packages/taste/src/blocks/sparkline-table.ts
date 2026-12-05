import { BlockPropertyError, keysOf, names, counts } from "../block-props.js"
import { measures } from "../measure-property.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { formats } from "../variables.js"
import { defineBlock } from "./define-block.js"
import { attentionKey, type History, readHistories } from "./measure-history.js"
import { type RuledRow, ruledGrid, stacked } from "./table.js"
import { sourceLine, sourceProperty } from "./source-line.js"

const rules = counts({ fewest: 3, most: 18 })
const atLeast = "≥ "
const atMost = "≤ "
const band = "{space.150}"
const tableBox = {
  x: 0,
  y: 0,
  w: "{layout.region.sparklineTable.w}",
  h: 0,
  rotation: 0,
  flipH: false,
  flipV: false,
} as const

type Column = {
  readonly name: string
  readonly heading: string
  readonly align: "start" | "end"
  readonly content: (history: History) => readonly Child[]
}

function columnsOf(histories: readonly History[], periods: readonly string[], kit: Kit): readonly Column[] {
  const targeted = histories.some(({ target }) => target !== undefined)
  return [
    {
      name: "Measure",
      heading: "Measure",
      align: "start",
      content: ({ name }) => [kit.part("cell", { name: "Name", text: name })],
    },
    ...(targeted
      ? [
          {
            name: "Target",
            heading: "Target",
            align: "end",
            content: ({ target, better }: History) => [
              kit.part("cell", {
                name: "Target",
                text: target === undefined ? "" : `${better === "up" ? atLeast : atMost}${target}`,
                align: "end",
              }),
            ],
          } satisfies Column,
        ]
      : []),
    {
      name: "Latest",
      heading: periods.at(-1)!,
      align: "end",
      content: ({ latest, misses }) => [
        ...(misses ? [kit.part("status-mark", { name: "Status", state: "caution" })] : []),
        kit.part("value-label", {
          name: "Value",
          text: latest ?? "No data",
          treatment: "table",
          figures: "tabular",
          align: "right",
          weight: "bold",
          emphasis: latest === undefined ? "muted" : "default",
        }),
      ],
    },
    {
      name: "Change",
      heading: `vs ${periods.at(-2)!}`,
      align: "end",
      content: ({ sincePrevious, better }) => [
        sincePrevious === undefined
          ? kit.part("cell", { name: "Change", text: "", align: "end" })
          : kit.part("delta", {
              name: "Change",
              value: sincePrevious.size,
              direction: sincePrevious.direction,
              better,
              mark: "sign",
              size: "small",
              emphasis: "muted",
            }),
      ],
    },
    {
      name: "Trend",
      heading: "Trend",
      align: "start",
      content: ({ trend, misses }) => [
        trend === undefined
          ? kit.part("label", { name: "Trend", text: "No trend yet", size: "caption", emphasis: "muted", fit: "hug" })
          : kit.part("sparkline", {
              name: "Trend",
              points: trend,
              size: "word",
              emphasis: misses ? "emphasised" : "muted",
            }),
      ],
    },
  ]
}

const headingOf = ({ heading }: Column, kit: Kit): readonly Child[] => [
  kit.part("label", { name: "Heading", text: heading, size: "small", emphasis: "muted", fit: "hug" }),
]

function readGroups(histories: readonly History[]): readonly string[] {
  const grouped = histories.filter(({ group }) => group !== "").length
  if (grouped > 0 && grouped < histories.length)
    throw new BlockPropertyError("measures", "sparkline-table: give every measure a group, or none")
  const seen = new Set<string>()
  return histories.flatMap(({ group }, at) => {
    if (group === "" || group === histories[at - 1]?.group) return []
    if (seen.has(group))
      throw new BlockPropertyError(
        "measures",
        `sparkline-table: keep the measures of group ${JSON.stringify(group)} together, one after another`,
      )
    seen.add(group)
    return [group]
  })
}

export const sparklineTable = defineBlock({
  name: "sparkline-table",
  need: "prove",
  purpose: "Report many measures, each with its trend.",
  guidance:
    "Three to eighteen measures, each with its latest value, its change on the period before and a word-sized trend line over the same periods. Give a measure its target to print it and mark the measures that miss it; set better to down when a lower value is better. Group neighbouring measures under a heading, or give them in order of importance. Each line is drawn on its own scale, which the note under the table says. One to four headline figures go to kpi-with-trend; tiles with a larger chart go to kpi-dashboard.",
  layout: "grid",
  forms: ["default", "compact"],
  minimum: { w: "{sizing.sparklineTable.minimum.w}" },
  props: {
    periods: names(
      [
        "Nov 2024",
        "Dec 2024",
        "Jan 2025",
        "Feb 2025",
        "Mar 2025",
        "Apr 2025",
        "May 2025",
        "Jun 2025",
        "Jul 2025",
        "Aug 2025",
        "Sep 2025",
        "Oct 2025",
      ],
      { min: 3, max: 48 },
      "different periods, oldest first, the same for every measure",
    ),
    measures: measures(
      [
        {
          name: "Calls answered within a minute",
          unit: "%",
          target: 80,
          group: "Speed",
          values: [72.4, 73.8, 74.1, 75.6, 76.9, 77.2, 78.8, 79.5, 80.6, 81.9, 82.7, 83.4],
        },
        {
          name: "Emails answered within a day",
          unit: "%",
          target: 90,
          group: "Speed",
          values: [88.2, 88.9, 89.6, 90.4, 90.1, 91.3, 92.0, 91.8, 92.6, 93.1, 93.5, 94.2],
        },
        {
          name: "Average call length",
          unit: " min",
          target: 7,
          better: "down",
          group: "Speed",
          values: [7.4, 7.3, 7.3, 7.2, 7.0, 6.9, 6.9, 6.8, 6.8, 6.7, 6.7, 6.6],
        },
        {
          name: "Issues resolved on first contact",
          unit: "%",
          target: 75,
          group: "Quality",
          values: [74.1, 73.6, 73.2, 72.8, 72.1, 71.5, 71.0, 70.2, 69.8, 69.1, 68.5, 67.9],
        },
        {
          name: "Complaints closed within ten days",
          unit: "%",
          target: 95,
          group: "Quality",
          values: [95.8, 95.1, 94.6, 93.9, 93.2, 92.8, 91.9, 91.2, 90.4, 89.8, 89.1, 88.3],
        },
        {
          name: "Customers satisfied with the call",
          unit: "%",
          target: 85,
          group: "Quality",
          values: [85.9, 86.2, 86.4, 86.1, 86.8, 87.3, 87.1, 87.9, 88.2, 88.6, 89.0, 89.7],
        },
      ],
      true,
    ),
    source: sourceProperty,
  },
  variants: [],
  advice:
    "Keep the measures that need attention and move the rest to a backup slide with the same columns, or split the measures into two tables side by side.",
  build: ({ source, periods, measures: given }, kit, form) => {
    if (given.length < rules.fewest)
      throw new BlockPropertyError(
        "measures",
        "sparkline-table: give at least three measures; one or two with history go to kpi-with-trend, and without history to kpi",
      )
    if (given.length > rules.most)
      throw new BlockPropertyError(
        "measures",
        "sparkline-table: show at most eighteen measures; keep those that need attention and move the rest to a backup slide with the same columns",
      )
    const histories = readHistories("sparkline-table", periods, given, {
      drawTarget: false,
      headroom: kit.number("{layout.region.measureHistory.headroomShare}"),
    })
    const groups = readGroups(histories)
    const columns = columnsOf(histories, periods, kit)
    const wide = kit.number("{layout.slide.w}") === formats.find(({ name }) => name === "wide")?.size.w
    const gutter = wide && form === "default" ? "{space.600}" : "{space.300}"
    const holder =
      (key: string, kind: RuledRow["kind"], row: number) =>
      (column: Column, at: number): Child => ({
        type: "frame",
        name: `${column.name}: ${key}`,
        props: {
          cell: { row, col: at },
          sizing: { w: "fill", h: "fill" },
          layout: {
            mode: "row",
            gap: "{space.100}",
            padding: { t: kind === "head" ? 0 : band, r: 0, b: band, l: at === 0 ? 0 : gutter },
            align: `${kind === "head" ? "bottom" : "center"}-${column.align === "end" ? "right" : "left"}`,
          },
        },
        children: kind === "head" ? headingOf(column, kit) : [],
      })
    const keys = keysOf(
      histories.map(({ key }) => key),
      (at) => `Measure ${String(at + 1)}`,
      ["Header", ...groups.map((group) => `Group ${group}`)],
    )
    const rows: readonly RuledRow[] = [
      {
        key: "Header",
        kind: "head",
        cells: (row) => columns.map(holder("Header", "head", row)),
      },
      ...histories.flatMap((history, at): readonly RuledRow[] => [
        ...(history.group !== "" && history.group !== histories[at - 1]?.group
          ? [
              {
                key: `Group ${history.group}`,
                kind: "heading",
                cells: (row: number) => [
                  {
                    type: "frame",
                    name: `Group: ${history.group}`,
                    props: {
                      cell: { row, col: 0, colSpan: columns.length },
                      sizing: { w: "fill", h: "fill" },
                      layout: { mode: "row", gap: 0, padding: { t: band, r: 0, b: band, l: 0 }, align: "bottom-left" },
                    },
                    children: [
                      kit.part("cell", { name: `Name: Group ${history.group}`, text: history.group, weight: "bold" }),
                    ],
                  } satisfies LayoutFrame,
                ],
              } satisfies RuledRow,
            ]
          : []),
        {
          key: keys[at]!,
          kind: "body",
          cells: (row: number) =>
            columns.map((column, place) => {
              const frame = holder(keys[at]!, "body", row)(column, place) as LayoutFrame
              return { ...frame, children: column.content(history) }
            }),
        },
      ]),
    ]
    const table: LayoutFrame = {
      type: "frame",
      name: "Sparkline table",
      props: { box: tableBox, sizing: { w: "fixed", h: "hug" }, layout: { ...stacked, gap: "{gap.related}" } },
      children: [
        ruledGrid(
          kit,
          "Rows",
          columns.map(({ name }) => (name === "Measure" ? { fr: 1 } : "hug")),
          rows,
        ),
        attentionKey(
          histories,
          `Trend lines run from ${periods[0]!} to ${periods.at(-1)!}, each on its own scale.`,
          kit,
        ),
        ...sourceLine(kit, source),
      ],
    }
    return table
  },
})
