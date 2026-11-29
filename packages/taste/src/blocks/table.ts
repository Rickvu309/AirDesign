import { doomFromTree, measureWith, resolveSlide, type Theme, type TreeNode, type Variables } from "@airdesign/doom"
import { BlockPropertyError, blockRules, gridMost, list, share, text, type Values } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/definition.js"
import { defineBlock, type Minimum } from "./definition.js"
import { isTextColumn, isTotal, numberColumn } from "./table-values.js"

const tableProps = (rows: readonly (readonly string[])[]) => ({
  rows: list(list(text(""), [], gridMost.columns), rows, gridMost.rows, "rows of text cells, the header first"),
  widths: list(
    share,
    [],
    gridMost.columns,
    "a share for each column; left empty, short columns take one share and columns of sentences more",
  ),
  focus: text("", "a row's first cell or a column's heading, or \"\" for none"),
})

type TableProps = Values<ReturnType<typeof tableProps>>

function unique(names: readonly string[], fallback: (at: number) => string, taken: readonly string[] = []) {
  const used = new Set(taken)
  return names.map((name, at) => {
    const base = name.trim() === "" || used.has(name.trim()) ? fallback(at) : name.trim()
    let chosen = base
    for (let count = 2; used.has(chosen); count += 1) chosen = `${base} ${String(count)}`
    used.add(chosen)
    return chosen
  })
}

function sharesOf(columns: readonly (readonly string[])[], aligns: readonly ("start" | "end")[]): readonly number[] {
  const texts = columns.map(isTextColumn)
  const short = texts.filter((text) => !text).length
  const [lead = 1, ...rest] = texts.map((text) => (text ? short + 1 : 1))
  const besideNumbers = aligns.slice(1).every((align) => align === "end")
  return [besideNumbers ? Math.max(lead, rest.length / 2) : lead, ...rest]
}

function tableFrame(block: string, root: string, { rows, widths, focus }: TableProps, kit: Kit): LayoutFrame {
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
  const names = unique(header, (at) => `Column ${String(at + 1)}`)
  const rowNames = unique(
    body.map((row) => row[0] ?? ""),
    (at) => `Row ${String(at + 1)}`,
    ["Header"],
  )
  const cellsOf = (row: readonly string[], role: "head" | "body", bold: (column: number) => boolean, lit: boolean) =>
    row.map((words, column) =>
      kit.part("cell", {
        name: names[column],
        text: words,
        role,
        align: aligns[column],
        weight: bold(column) ? "bold" : "regular",
        emphasis: lit || column === focusColumn ? "emphasised" : "default",
      }),
    )
  const grid = (top: "{space.150}" | 0) =>
    ({
      sizing: { w: "fill", h: "hug" },
      layout: {
        mode: "grid",
        columns: shares.map((fr) => ({ fr })),
        rows: ["hug"],
        gap: "{space.350}",
        padding: { t: top, r: 0, b: "{space.150}", l: 0 },
      },
    }) as const
  const rowOf = (row: readonly string[], at: number): Child => {
    const name = rowNames[at] ?? ""
    const last = at === body.length - 1
    const children = cellsOf(row, "body", (column) => column === 0 || (total && last), at === focusRow)
    if (total && last) return kit.part("header-row", { name, side: "top" }, { ...grid("{space.150}"), children })
    if (last || (total && at === body.length - 2)) return { type: "frame", name, props: grid("{space.150}"), children }
    return kit.part("row", { name }, { ...grid("{space.150}"), children })
  }
  return {
    type: "frame",
    name: root,
    props: {
      box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
      layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
    },
    children: [
      kit.part("header-row", { name: "Header" }, { ...grid(0), children: cellsOf(header, "head", () => false, false) }),
      ...body.map(rowOf),
    ],
  }
}

const estimate = measureWith({})

function fitTable(block: string, tree: TreeNode, theme: Theme, variables: Variables) {
  const props = typeof tree.props === "object" ? tree.props : {}
  const w = props.box?.w ?? 0
  const h = Number(variables["layout.region.body.h"])
  const placed: TreeNode = {
    ...tree,
    props: { ...props, ...(props.box === undefined ? {} : { box: { ...props.box, x: 0, y: 0 } }) },
  }
  const grown = doomFromTree({ theme, size: { w, h }, slides: [{ children: [placed] }] })
  const [table] = resolveSlide(grown.doom, grown.slides[0]!, estimate)
  if (table !== undefined && table.box.h > h)
    throw new BlockPropertyError(
      "rows",
      `${block}: the header and ${String(table.children.length - 1)} rows need ${String(Math.ceil(table.box.h))} px and a slide's body holds ${String(Math.floor(h))} px. Keep the rows the title needs and total the rest in one row, or split the rows across slides.`,
    )
}

export function tableBlock(definition: {
  readonly name: string
  readonly root: string
  readonly need: string
  readonly guidance: string
  readonly minimum: Minimum
  readonly rows: readonly (readonly string[])[]
}) {
  return defineBlock({
    name: definition.name,
    need: definition.need,
    guidance: definition.guidance,
    layout: "grid",
    minimum: definition.minimum,
    props: tableProps(definition.rows),
    variants: [],
    build: (props, kit) => tableFrame(definition.name, definition.root, props, kit),
    fit: (tree, theme, variables) => fitTable(definition.name, tree, theme, variables),
  })
}

export const table = tableBlock({
  name: "table",
  root: "Table",
  need: "Look up exact values.",
  minimum: blockRules({ w: 624 }),
  guidance:
    "Put the numbers the reader compares down a column. The first row is the header with each column's unit, the first column names the rows, and a last row starting Total becomes the total under a rule. More rows than a slide's body holds are refused: total the rest or split the slide.",
  rows: [
    ["Segment", "FY26 revenue, $M", "Share, %", "Growth, %"],
    ["Enterprise", "18.6", "37", "18"],
    ["Mid-market", "14.9", "30", "14"],
    ["SMB", "7.9", "16", "4"],
    ["Partners", "3.0", "6", "−6"],
    ["Public sector", "2.9", "6", "21"],
    ["Online", "2.6", "5", "37"],
    ["Total", "49.9", "100", "13"],
  ],
})
