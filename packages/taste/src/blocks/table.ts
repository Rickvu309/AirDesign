import { nodeId, propOf } from "@airdesign/doom"
import { BlockPropertyError, gridMost, list, share, text, type Values, keysOf, counts } from "../block-props.js"
import { type Child, type LayoutFrame, type LayoutProps, columnFrame, rowFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import type { states } from "../parts/status-mark.js"
import { titleMeaning } from "./chart.js"
import { defineBlock, type Laid, type Minimum } from "./define-block.js"
import type { Need } from "./needs.js"
import { sourceLine, sourceProperty } from "./source-line.js"
import {
  type Column,
  type Grid,
  type Padding,
  type Space,
  gridOf,
  none,
  shared,
  stacked,
  tableGrid,
} from "./table-layout.js"
import { isTextColumn, isTotal, numberColumn } from "./table-values.js"

export { type Column, type Grid, gridOf, none, shared, stacked, tableGrid } from "./table-layout.js"

const tableProps = (
  rows: readonly (readonly string[])[],
  focus = text("", "a row's first cell or a column's heading, or \"\" for none"),
  widths = "a share for each column; left empty, short columns take one share and columns of sentences more",
) => ({
  rows: list(list(text(""), [], gridMost.columns), rows, gridMost.rows, "rows of text cells, the header first"),
  widths: list(share, [], gridMost.columns, widths),
  focus,
})

type TableProps = Values<ReturnType<typeof tableProps>>

export function fitTableWidth({ doom, drawn, variables }: Laid, advice: string): void {
  const minimum = propOf(doom.nodes.get(nodeId(drawn.id)), "sizing")?.minW ?? 0
  if (minimum > Number(variables["layout.region.body.w"]))
    throw new BlockPropertyError("box", `Use a wider slide for these periods. ${advice}`)
}

function sharesOf(columns: readonly (readonly string[])[], aligns: readonly ("start" | "end")[]): readonly number[] {
  const texts = columns.map(isTextColumn)
  const short = texts.filter((text) => !text).length
  const [lead = 1, ...rest] = texts.map((text) => (text ? short + 1 : 1))
  const besideNumbers = aligns.slice(1).every((align) => align === "end")
  return [besideNumbers ? Math.max(lead, rest.length / 2) : lead, ...rest]
}

export function readTable(
  block: string,
  rows: TableProps["rows"],
  widths: TableProps["widths"],
  taken: readonly string[] = [],
  reserved: readonly string[] = ["Header"],
) {
  const columns = Math.max(0, ...rows.map((row) => row.length))
  if (rows.length < 2 || columns === 0)
    throw new BlockPropertyError("rows", `${block}: rows needs a header row and at least one row below it.`)
  if (widths.length > 0 && widths.length !== columns)
    throw new BlockPropertyError(
      "widths",
      `${block}: widths needs one share for each of the ${String(columns)} columns.`,
    )
  const padded = rows.map((row) => Array.from({ length: columns }, (_, at) => row[at] ?? ""))
  const [header = [], ...body] = padded
  const names = keysOf(header, (at) => `Column ${String(at + 1)}`, taken)
  const rowNames = keysOf(
    body.map((row) => row[0] ?? ""),
    (at) => `Row ${String(at + 1)}`,
    reserved,
  )
  return { header, body, names, rowNames }
}

export function ruledHeading(
  kit: Kit,
  name: string,
  children: readonly Child[],
  layout: LayoutProps,
  side: "bottom" | "top" = "bottom",
): Child {
  return kit.part("header-row", { name, side }, { ...layout, children })
}

export function plottedRow(kit: Kit, name: string, children: readonly Child[]): Child {
  return kit.part("row", { name, rule: "plot" }, { children })
}

export function tableRow(
  kit: Kit,
  name: string,
  children: readonly Child[],
  layout: LayoutProps,
  separator: "rule" | "space" | "table-divider" = "rule",
): Child {
  const place = { ...layout, children }
  return separator === "table-divider"
    ? kit.part("rule", { name, treatment: separator }, place)
    : kit.part("row", { name, rule: separator === "space" ? "none" : "bottom" }, place)
}

type RowArrow = { readonly name: string; readonly from: string; readonly to: string }

export function ruledRows(
  kit: Kit,
  {
    header,
    body,
    rowNames,
    total,
    grid,
    heading,
    tableRules = false,
    separator = "rule",
    arrow,
  }: {
    readonly header: readonly Child[]
    readonly body: readonly (readonly Child[])[]
    readonly rowNames: readonly string[]
    readonly total: boolean
    readonly grid: Grid
    readonly heading?: (at: number) => boolean
    readonly tableRules?: boolean
    readonly separator?: "rule" | "space"
    readonly arrow?: (at: number) => RowArrow
  },
): readonly [Child, ...Child[]] {
  const headingOf = (
    name: string,
    children: readonly Child[],
    layout: LayoutProps,
    side: "bottom" | "top" = "bottom",
  ) => ruledHeading(kit, name, children, layout, side)
  const rowOf = (cells: readonly Child[], at: number): Child => {
    const name = rowNames[at] ?? ""
    const link = arrow?.(at)
    const children = link === undefined ? cells : [...cells, kit.part("arrow", { ...link, ends: "clear" })]
    const last = at === body.length - 1
    if (heading?.(at) === true) return headingOf(name, children, grid("body"))
    if (total && last)
      return tableRules
        ? kit.part("rule", { name, treatment: "table total" }, { ...grid("body"), children })
        : headingOf(name, children, grid("body"), "top")
    if (last || (total && at === body.length - 2)) return { type: "frame", name, props: grid("last"), children }
    return tableRow(kit, name, children, grid("body"), separator)
  }
  return [headingOf("Header", header, grid("head")), ...body.map(rowOf)]
}

export type RuledRow = {
  readonly key: string
  readonly kind: "head" | "heading" | "body"
  readonly ruleFrom?: number
  readonly cells: (row: number) => readonly Child[]
}

export function headedGrid(
  kit: Kit,
  {
    columns,
    gap,
    header,
    body,
  }: {
    readonly columns: readonly Column[]
    readonly gap: Space
    readonly header: { readonly name: string; readonly cells: readonly Child[] }
    readonly body: Omit<Parameters<typeof tableGrid>[0], "columns" | "gap">
  },
): readonly [Child, LayoutFrame] {
  return [
    ruledHeading(kit, header.name, header.cells, gridOf(columns, gap, () => none)("head")),
    tableGrid({ ...body, columns, gap }),
  ]
}

export function ruledGrid(kit: Kit, name: string, columns: readonly Column[], rows: readonly RuledRow[]): LayoutFrame {
  const last = rows.findLastIndex(({ kind }) => kind === "body")
  const ruleOf = ({ key, kind, ruleFrom = 0 }: RuledRow, row: number): readonly Child[] => {
    const across = {
      cell: { row, col: ruleFrom, colSpan: columns.length - ruleFrom },
      sizing: { w: "fill", h: "fill" },
    } as const
    if (kind !== "body") return [kit.part("header-row", { name: `Rule: ${key}` }, across)]
    return row === last ? [] : [kit.part("row", { name: `Rule: ${key}` }, across)]
  }
  return tableGrid({
    name,
    columns,
    rows: rows.map(() => "hug"),
    cells: (row) => {
      const entry = rows[row]
      return entry === undefined ? [] : [...ruleOf(entry, row), ...entry.cells(row)]
    },
  })
}

function tableFrame(
  block: string,
  root: string,
  { rows, widths, focus, source }: TableProps & { readonly source: string },
  kit: Kit,
  rowLabels: boolean,
  width: `{${string}}`,
  title = "",
  rowInset: Space = "{space.150}",
): LayoutFrame {
  const { header, body, names, rowNames } = readTable(
    block,
    rows,
    widths,
    [],
    title === "" ? undefined : ["Header", "Title"],
  )
  const bodyOf = (column: number) => body.map((row) => row[column] ?? "")
  const aligns = header.map((_, column) => (column > 0 && numberColumn(bodyOf(column)) ? "end" : "start"))
  const shares =
    widths.length > 0
      ? widths
      : sharesOf(
          header.map((_, column) => bodyOf(column)),
          aligns,
        )
  const wanted = focus.trim()
  const focusRow = wanted === "" ? -1 : body.findIndex((row) => row[0]?.trim() === wanted)
  const focusColumn = wanted === "" || focusRow >= 0 ? -1 : header.findIndex((cell) => cell.trim() === wanted)
  if (wanted !== "" && focusRow < 0 && focusColumn < 0)
    throw new BlockPropertyError(
      "focus",
      `${block}: focus names no row or column. Give the first cell of a row or the heading of a column.`,
    )
  const total = body.length > 1 && isTotal(body.at(-1)?.[0] ?? "")
  const cellsOf = (row: readonly string[], role: "head" | "body", bold: (column: number) => boolean, lit: boolean) =>
    row.map((words, column) => {
      const emphasis = lit || column === focusColumn ? "emphasised" : "default"
      const weight = bold(column) ? "bold" : "regular"
      const align = aligns[column] === "end" ? "right" : "left"
      const name = names[column]
      if (block === "table") {
        if (column === 0)
          return kit.part("label", {
            name,
            text: words,
            treatment: role === "head" ? "table heading" : "table stub",
            align,
            weight,
            emphasis,
          })
        if (role === "body" && align === "right")
          return kit.part("value-label", {
            name,
            text: words,
            treatment: "table",
            figures: "tabular",
            align,
            weight,
            emphasis,
          })
      }
      if (rowLabels && role === "body" && column === 0)
        return kit.part("label", { name, text: words, weight, emphasis, table: role })
      return kit.part("cell", {
        name: names[column],
        text: words,
        role,
        align: aligns[column],
        weight,
        emphasis,
      })
    })
  const grid = gridOf(shared(shares), "{space.350}", (kind) => ({
    t: kind === "head" ? (title === "" ? 0 : "{space.150}") : rowInset,
    r: 0,
    b: kind === "head" ? "{space.150}" : rowInset,
    l: 0,
  }))
  const last = body.length - 1
  return {
    type: "frame",
    name: root,
    props: { box: { ...bodyBox, w: width }, sizing: { w: "fixed", h: "hug" }, layout: stacked },
    children: [
      ...(title === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
      ...ruledRows(kit, {
        header: cellsOf(header, "head", () => false, false),
        body: body.map((row, at) =>
          cellsOf(row, "body", (column) => (column === 0 && !rowLabels) || (total && at === last), at === focusRow),
        ),
        rowNames,
        total,
        grid,
        tableRules: block === "table",
      }),
      ...sourceLine(kit, source),
    ],
  }
}

const bodyBox = { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false } as const

export const underRule = (kind: Parameters<Grid>[0]): Padding => ({
  t: 0,
  r: 0,
  b: kind === "head" ? "{part.header-row.weight}" : kind === "body" ? "{part.row.weight}" : 0,
  l: 0,
})

const optionRules = counts({ fewest: 2, most: 5, criteriaShareFrom: 3 })
const marks: Readonly<Record<string, (typeof states)[number]>> = {
  "+": "positive",
  "-": "negative",
  "−": "negative",
  "!": "caution",
  "=": "neutral",
}
const marked = /^([-+−!=])(?:\s+(.*))?$/u
const notAssessed = "Not assessed"
const gutter = "{space.200}"

function itemsOf(words: string, kit: Kit): readonly Child[] {
  const lines = words
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
  const keys = keysOf(lines.map((line) => marked.exec(line)?.[2] ?? line))
  const item = (key: string, state: (typeof states)[number] | undefined, said: string, muted: boolean): Child =>
    rowFrame(`Item: ${key}`, { sizing: { w: "fill", h: "hug" }, gap: "{space.150}", padding: none }, [
      ...(state === undefined
        ? []
        : [
            {
              type: "frame",
              name: "Mark",
              props: { sizing: { w: "hug", h: "hug" }, layout: { ...stacked, padding: { ...none, t: "{space.050}" } } },
              children: [kit.part("status-mark", { name: "Sign", state })],
            } satisfies Child,
          ]),
      ...(said === "" ? [] : [kit.part("cell", { name: "Words", text: said, emphasis: muted ? "muted" : "default" })]),
    ])
  if (lines.length === 0) return [item(notAssessed, undefined, notAssessed, true)]
  return lines.map((line, at) => {
    const [, sign, said = ""] = marked.exec(line) ?? []
    return sign === undefined ? item(keys[at]!, undefined, line, false) : item(keys[at]!, marks[sign], said, false)
  })
}

function optionsFrame(
  block: string,
  root: string,
  { rows, widths, focus }: TableProps,
  criteriaShare: number,
  kit: Kit,
): LayoutFrame {
  const { header, body, names, rowNames } = readTable(block, rows, widths, ["Highlight"])
  const options = header.length - 1
  if (options < optionRules.fewest)
    throw new BlockPropertyError(
      "rows",
      `${block}: give at least two options, each a column after the criteria column. To weigh one choice, use pros and cons.`,
    )
  if (options > optionRules.most)
    throw new BlockPropertyError(
      "rows",
      `${block}: put at most five options side by side. Screen the rest out on the stated criteria and show the screening on its own slide.`,
    )
  const wanted = focus.trim()
  const pick = wanted === "" ? -1 : header.findIndex((cell, at) => at > 0 && cell.trim() === wanted)
  if (wanted !== "" && pick < 0)
    throw new BlockPropertyError(
      "focus",
      `${block}: focus names no option. Give the recommended option's name from the header row, or "" while no option is recommended.`,
    )
  const counted = Math.max(options, optionRules.criteriaShareFrom)
  const criteria = (counted * criteriaShare) / (1 - criteriaShare)
  const shares = widths.length > 0 ? widths : [criteria, ...header.slice(1).map(() => 1)]
  const holder = (column: number, kind: "head" | "body", children: readonly Child[]): Child =>
    columnFrame(
      names[column] ?? "",
      {
        cell: { row: 0, col: column },
        sizing: { w: "fill", h: "fill" },
        gap: "{space.100}",
        padding: {
          t: kind === "head" ? gutter : "{space.150}",
          r: gutter,
          b: "{space.150}",
          l: column === 0 ? 0 : gutter,
        },
        align: kind === "head" ? "bottom-left" : "top-left",
      },
      children,
    )
  const band = (round: "top" | "bottom" | "none") =>
    pick < 0 ? [] : [kit.part("highlight", { name: "Highlight", round }, { cell: { row: 0, col: pick } })]
  const heads = [
    ...band("top"),
    ...header.map((words, column) =>
      holder(
        column,
        "head",
        column === 0
          ? [kit.part("cell", { name: "Name", text: words, role: "head" })]
          : [
              ...(column === pick
                ? [kit.part("tag", { name: "Tag", text: "Recommended", emphasis: "emphasised" })]
                : []),
              kit.part("label", { name: "Name", text: words, size: "small" }),
            ],
      ),
    ),
  ]
  const entries = (row: readonly string[], at: number) => [
    ...band(at === body.length - 1 ? "bottom" : "none"),
    ...row.map((words, column) =>
      holder(
        column,
        "body",
        column === 0 ? [kit.part("cell", { name: "Name", text: words, weight: "bold" })] : itemsOf(words, kit),
      ),
    ),
  ]
  const grid = gridOf(shared(shares), 0, underRule)
  return {
    type: "frame",
    name: root,
    props: { box: bodyBox, sizing: { w: "fixed", h: "hug" }, layout: stacked },
    children: ruledRows(kit, { header: heads, body: body.map(entries), rowNames, total: false, grid }),
  }
}

export function pairedFrame(
  kit: Kit,
  {
    root,
    sides,
    headings,
    pairs,
  }: {
    readonly root: string
    readonly sides: readonly [string, string]
    readonly headings: readonly [string, string]
    readonly pairs: readonly (readonly [string, string])[]
  },
): LayoutFrame {
  const keys = keysOf(pairs.map(([first]) => first))
  const grid = gridOf(shared([1, 1]), "{space.600}", (kind) => ({
    t: kind === "head" ? 0 : "{space.250}",
    r: 0,
    b: "{space.250}",
    l: 0,
  }))
  return {
    type: "frame",
    name: root,
    props: { box: bodyBox, sizing: { w: "fixed", h: "hug" }, layout: stacked },
    children: ruledRows(kit, {
      header: headings.map((words, at) => kit.part("cell", { name: sides[at], text: words, weight: "bold" })),
      body: pairs.map((pair) => pair.map((words, at) => kit.part("cell", { name: sides[at], text: words }))),
      rowNames: keys.map((key) => `Pair: ${key}`),
      total: false,
      grid,
    }),
  }
}

const tableAdvice = "Keep the rows the title needs and total the rest in one row, or split the rows across slides."

export function tableBlock(definition: {
  readonly name: string
  readonly root: string
  readonly need: Need
  readonly purpose: string
  readonly guidance: string
  readonly minimum: Minimum
  readonly width: `{${string}}`
  readonly rows: readonly (readonly string[])[]
  readonly rowLabels?: boolean
  readonly title: string
  readonly rowInset: Space
}) {
  return defineBlock({
    name: definition.name,
    need: definition.need,
    purpose: definition.purpose,
    guidance: definition.guidance,
    layout: "grid",
    minimum: definition.minimum,
    props: { title: text(definition.title, titleMeaning), ...tableProps(definition.rows), source: sourceProperty },
    variants: [],
    build: (props, kit) =>
      tableFrame(
        definition.name,
        definition.root,
        props,
        kit,
        definition.rowLabels ?? false,
        definition.width,
        props.title.trim(),
        definition.rowInset,
      ),
    advice: tableAdvice,
  })
}

export function optionsBlock(definition: {
  readonly criteriaShare: `{${string}}`
  readonly name: string
  readonly root: string
  readonly need: Need
  readonly purpose: string
  readonly guidance: string
  readonly minimum: Minimum
  readonly rows: readonly (readonly string[])[]
  readonly focus: string
}) {
  return defineBlock({
    name: definition.name,
    need: definition.need,
    purpose: definition.purpose,
    guidance: definition.guidance,
    layout: "grid",
    minimum: definition.minimum,
    props: tableProps(
      definition.rows,
      text(definition.focus, 'the recommended option\'s name from the header row, or "" while none is recommended'),
      "a share for each column; left empty, the criteria take a fifth and the options share the rest equally",
    ),
    variants: [],
    build: (props, kit) =>
      optionsFrame(definition.name, definition.root, props, kit.number(definition.criteriaShare), kit),
    advice:
      "Keep the criteria that decide on this slide, and move the rest to a second table with the options in the same order.",
  })
}

export const table = defineBlock({
  name: "table",
  need: "prove",
  purpose: "Look up exact values.",
  layout: "grid",
  minimum: { w: "{sizing.table.minimum.w}" },
  guidance:
    "Put the numbers the reader compares down a column. The first row is the header with each column's unit, the first column names the rows, and a last row starting Total becomes the total under a rule. More rows than a slide's body holds are refused: total the rest or split the slide. State the finding in the title.",
  props: {
    title: text("", titleMeaning),
    ...tableProps([
      ["Segment", "FY26 revenue, $M", "Share, %", "Growth, %"],
      ["Enterprise", "18.6", "37", "18"],
      ["Mid-market", "14.9", "30", "14"],
      ["Small business", "7.9", "16", "4"],
      ["Partners", "3.0", "6", "−6"],
      ["Public sector", "2.9", "6", "21"],
      ["Online", "2.6", "5", "37"],
      ["Total", "49.9", "100", "13"],
    ]),
    source: sourceProperty,
  },
  variants: [],
  build: (props, kit) => tableFrame("table", "Table", props, kit, false, "{layout.region.body.w}", props.title.trim()),
  advice: tableAdvice,
})
