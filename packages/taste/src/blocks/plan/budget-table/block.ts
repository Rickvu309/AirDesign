import {
  advise,
  BlockPropertyError,
  gridMost,
  keysOf,
  list,
  text,
  type Values,
  counts,
  quote,
} from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { gridOf, none, readTable, ruledRows, shared, stacked } from "../../../families/tables/index.js"

const budgetRules = counts({ fewestPeriods: 2, mostPeriods: 6, fewestLines: 2, mostLines: 8 })
const figure = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(e?)$/u
const nothing = /^(?:0|[-\u2013\u2014])$/u
const noSpend = "0"
const estimated = "Figures marked e are estimates."
const totalName = "Total"
const subtotalName = "Subtotal"
const gutter = "{space.200}"
const band = "{space.150}"
const bodyBox = { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false } as const

const advice = 'Group small cost lines into one line named "Other" and keep the detail on a backup slide.'

type Cost = { readonly value: number; readonly digits: number; readonly estimate: boolean } | "none" | "unknown"

const budgetProps = (rows: readonly (readonly string[])[]) => ({
  rows: list(
    list(text(""), [], gridMost.columns),
    rows,
    gridMost.rows,
    "rows of text cells: the header first with the currency and unit, such as $ million, chosen so figures keep three digits, then one period per column, earliest first; then one row per cost line with a figure for each period, e after an estimate, 0 where nothing is spent and an empty cell where the cost is not known yet; a row that carries only a name starts a group",
  ),
})

type BudgetProps = Values<ReturnType<typeof budgetProps>>

function costOf(line: string, said: string): Cost {
  const words = said.trim()
  if (words === "") return "unknown"
  if (nothing.test(words)) return "none"
  const found = figure.exec(words)
  if (found === null)
    throw new BlockPropertyError(
      "rows",
      `budget-table: write each cost of ${JSON.stringify(line)} as a figure in the header's unit, such as 1,200, with e after an estimate, such as 450e, 0 where nothing is spent, or nothing where it is not known yet, not ${JSON.stringify(said)}.`,
    )
  const [, whole = "", fraction = "", mark] = found
  return {
    value: Number(`${whole.replaceAll(",", "")}.${fraction || "0"}`),
    digits: fraction.length,
    estimate: mark === "e",
  }
}

function sumOf(costs: readonly Cost[]): Cost {
  if (costs.includes("unknown")) return "unknown"
  const spent = costs.filter((cost) => cost !== "none" && cost !== "unknown")
  if (spent.length === 0) return "none"
  return {
    value: spent.reduce((sum, { value }) => sum + value, 0),
    digits: Math.max(...spent.map(({ digits }) => digits)),
    estimate: spent.some(({ estimate }) => estimate),
  }
}

function wordsOf(cost: Cost): string {
  if (cost === "none") return noSpend
  if (cost === "unknown") return ""
  const shown = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: cost.digits,
    maximumFractionDigits: cost.digits,
  }).format(cost.value)
  return cost.estimate ? `${shown}e` : shown
}

type Line = { readonly name: string; readonly costs: readonly Cost[] }
type Group = { readonly name: string; readonly lines: Line[] }

function groupsOf(rows: BudgetProps["rows"], body: readonly (readonly string[])[]): readonly Group[] {
  const groups: Group[] = []
  body.forEach((row, at) => {
    const [name = "", ...cells] = row
    if (name.trim() === "")
      throw new BlockPropertyError("rows", "budget-table: name every cost line by what the money buys.")
    if (rows[at + 1]?.length === 1) groups.push({ name: name.trim(), lines: [] })
    else {
      const line = { name: name.trim(), costs: cells.map((cell) => costOf(name, cell)) }
      const last = groups.at(-1)
      if (last === undefined) groups.push({ name: "", lines: [line] })
      else last.lines.push(line)
    }
  })
  if (groups.length > 1 && groups[0]!.name === "")
    throw new BlockPropertyError(
      "rows",
      "budget-table: start the table with a group's name when the cost lines fall into groups, so every line belongs to one.",
    )
  const empty = groups.find(({ lines }) => lines.length === 0)
  if (empty !== undefined)
    throw new BlockPropertyError(
      "rows",
      `budget-table: the group ${quote(empty.name)} has no cost lines; give it some or leave it out.`,
    )
  return groups
}

function budgetFrame({ rows }: BudgetProps, kit: Kit): LayoutFrame {
  const { header, body } = readTable("budget-table", rows, [], [], ["Header", totalName])
  const [unit = "", ...periods] = header
  if (unit.trim() === "")
    throw new BlockPropertyError(
      "rows",
      "budget-table: write the currency and unit every figure is in, such as $ thousand, in the header's first cell.",
    )
  if (periods.length === 0)
    throw new BlockPropertyError("rows", "budget-table: name at least one period in the header, after the unit.")
  if (periods.length < budgetRules.fewestPeriods)
    advise(
      "rows",
      "block-form",
      "One period makes the Total column repeat the period. Add the other periods, or show the total with the kpi block.",
    )
  if (periods.length > budgetRules.mostPeriods)
    advise(
      "rows",
      "block-count",
      `${String(periods.length)} periods are more than the ${String(budgetRules.mostPeriods)} a budget table reads well with. Add the later ones into one column, or put them on a second slide.`,
    )
  const groups = groupsOf(rows, body)
  const lines = groups.flatMap((group) => group.lines)
  if (lines.length < budgetRules.fewestLines)
    advise(
      "rows",
      "block-form",
      "One cost line makes the Total row repeat the line. Add the other lines, or show its cost over time in a column chart.",
    )
  if (lines.length > budgetRules.mostLines)
    advise(
      "rows",
      "block-count",
      `${String(lines.length)} cost lines are more than the ${String(budgetRules.mostLines)} a budget table reads well with. ${advice}`,
    )
  const columns = [...periods, totalName]
  const withTotal = (costs: readonly Cost[]) => [...costs, sumOf(costs)]
  const byPeriod = (from: readonly Line[]) =>
    periods.map((_, at) => sumOf(from.map(({ costs }) => costs[at] ?? "unknown")))
  const labelShare = kit.number("{layout.region.budgetTable.labelShare}")
  const labelFr = (columns.length * labelShare) / (1 - labelShare)
  const grid = gridOf(shared([labelFr, ...columns.map(() => 1)]), gutter, (kind) => ({
    t: kind === "head" ? 0 : band,
    r: 0,
    b: band,
    l: 0,
  }))
  const cellsOf = (name: string, costs: readonly Cost[], bold: boolean) => [
    kit.part("cell", { name: "Name", text: name, weight: bold ? "bold" : "regular" }),
    ...costs.map((cost, at) =>
      kit.part("value-label", {
        name: columns[at]!,
        text: wordsOf(cost),
        table: "body",
        align: "right",
        weight: bold ? "bold" : "regular",
        emphasis: cost === "unknown" ? "muted" : "default",
      }),
    ),
  ]
  const named = groups.length > 1 || groups[0]!.name !== ""
  const groupKeys = keysOf(groups.map(({ name }) => name))
  const lineKeys = keysOf(lines.map(({ name }) => name))
  let at = 0
  const entries = groups.flatMap((group, index) => [
    ...(named
      ? [
          {
            heading: true,
            name: `Group: ${groupKeys[index]!}`,
            cells: [
              kit.part(
                "cell",
                { name: "Name", text: group.name, weight: "bold" },
                { cell: { row: 0, col: 0, colSpan: columns.length + 1 } },
              ),
            ],
          },
        ]
      : []),
    ...group.lines.map((line) => ({
      heading: false,
      name: `Line: ${lineKeys[at++]!}`,
      cells: cellsOf(line.name, withTotal(line.costs), false),
    })),
    ...(named
      ? [
          {
            heading: false,
            name: `${subtotalName}: ${groupKeys[index]!}`,
            cells: cellsOf(subtotalName, withTotal(byPeriod(group.lines)), true),
          },
        ]
      : []),
  ])
  const total = withTotal(byPeriod(lines))
  const marked = [...lines.flatMap(({ costs }) => costs), ...total].some(
    (cost) => typeof cost === "object" && cost.estimate,
  )
  const note: readonly Child[] = marked
    ? [
        columnFrame("Note", { sizing: { w: "fill", h: "hug" }, padding: { ...none, t: "{space.200}" } }, [
          kit.part("label", { name: "Words", text: estimated, size: "caption", emphasis: "muted" }),
        ]),
      ]
    : []
  return {
    type: "frame",
    name: "Budget",
    props: { box: bodyBox, sizing: { w: "fixed", h: "hug" }, layout: stacked },
    children: [
      ...ruledRows(kit, {
        header: [
          kit.part("cell", { name: "Name", text: unit.trim(), role: "head" }),
          ...columns.map((period) => kit.part("cell", { name: period, text: period, role: "head", align: "end" })),
        ],
        body: [...entries.map(({ cells }) => cells), cellsOf(totalName, total, true)],
        rowNames: [...entries.map(({ name }) => name), totalName],
        total: true,
        grid,
        heading: (at) => entries[at]?.heading === true,
      }),
      ...note,
    ],
  }
}

export const budgetTable = defineBlock({
  name: "budget-table",
  evidence: ["Exact figures, budgets or capacity by period"],
  purpose: "Show what a plan costs in each period.",
  guidance:
    "The header gives the currency and unit, such as $ million, chosen so figures keep three digits or fewer, and then two to six periods, earliest first. Each row below is a cost line named by what the money buys, with its figure for each period: e after an estimate, 0 where nothing is spent, and an empty cell where the cost is not known yet; a total over an empty cell stays empty. The block adds a total for each line and a total row, so the figures always add up, and marks a total as an estimate when one of its figures is. A row that carries only a name starts a group, and each group ends with its subtotal. It reads best with eight cost lines or fewer. For a statement with revenue and profit use the financial table, and for other exact figures use the table.",
  layout: "grid",
  minimum: { w: "{sizing.budgetTable.minimum.w}" },
  props: budgetProps([
    ["$ million", "2027", "2028", "2029"],
    ["Store fit-out", "1.20", "0.30", "0"],
    ["Crew hiring and training", "0.45", "0.38", "0.38"],
    ["Delivery vans", "0.60", "0.20", "0.20"],
    ["Software licences", "0.12", "0.14", "0.16e"],
  ]),
  variants: [],
  build: (props, kit) => budgetFrame(props, kit),
  advice,
})
