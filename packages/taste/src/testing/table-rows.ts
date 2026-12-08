import { expect, it, vi } from "vitest"
import type { TemplateNode } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { kitFor } from "../parts/index.js"
import type { Need } from "../families/kit/needs.js"

const fromTable = Symbol("assembled by table.ts")
const partName = Symbol("part name")
const heading = Symbol("heading part")

const nonTables = new Map([
  [
    "calendar-heat-map",
    "One daily series wraps into calendar weeks. Month labels group dates and weekday labels locate them.",
  ],
  [
    "kpi-with-trend",
    "Each figure has its own summary and sparkline. The endpoint labels sit on the time axis of that figure.",
  ],
  [
    "progress-bars",
    "Each goal has a progress plot. Its value and threshold labels follow marks along that plot's scale.",
  ],
  ["then-and-now", "Arrow-linked period cards use cells as card text, without rows or rules."],
  [
    "keyboard-shortcuts",
    "D63: A grouped list of actions and keys uses row rules, with no column heads or comparison across rows.",
  ],
])

function tableKit(kit: Kit): Kit {
  return {
    ...kit,
    part: (...args) => tableFrame(kit.part(...args)),
  }
}

function tableFrame<T extends TemplateNode>(frame: T): T {
  return Object.assign(frame, { [fromTable]: true })
}

function tableBuilt<D extends { build: (raw: unknown, kit: Kit, form?: string) => { frame: TemplateNode } }>(
  definition: D,
) {
  return {
    ...definition,
    build: (raw: unknown, kit: Kit, form?: string) => {
      const built = definition.build(raw, tableKit(kit), form)
      tableFrame(built.frame)
      return built
    },
  }
}

vi.mock("../families/tables/ruled-rows.js", async (original) => {
  const actual = await original<typeof import("../families/tables/ruled-rows.js")>()
  return {
    ...actual,
    ruledHeading: (...[kit, ...args]: Parameters<typeof actual.ruledHeading>) =>
      tableFrame(actual.ruledHeading(tableKit(kit), ...args)),
    ruledRows: (...[kit, ...args]: Parameters<typeof actual.ruledRows>) =>
      actual.ruledRows(tableKit(kit), ...args).map(tableFrame),
    tableRow: (...[kit, ...args]: Parameters<typeof actual.tableRow>) =>
      tableFrame(actual.tableRow(tableKit(kit), ...args)),
  }
})

vi.mock("../families/tables/table-layout.js", async (original) => {
  const actual = await original<typeof import("../families/tables/table-layout.js")>()
  return {
    ...actual,
    tableGrid: (...args: Parameters<typeof actual.tableGrid>) => tableFrame(actual.tableGrid(...args)),
  }
})

vi.mock("../families/tables/table.js", async (original) => {
  const actual = await original<typeof import("../families/tables/table.js")>()
  return {
    ...actual,
    plottedRow: (...[kit, ...args]: Parameters<typeof actual.plottedRow>) =>
      tableFrame(actual.plottedRow(tableKit(kit), ...args)),
    ruledGrid: (...[kit, ...args]: Parameters<typeof actual.ruledGrid>) =>
      tableFrame(actual.ruledGrid(tableKit(kit), ...args)),
    headedGrid: (...[kit, ...args]: Parameters<typeof actual.headedGrid>) => {
      const built = actual.headedGrid(tableKit(kit), ...args)
      const assembly = Symbol()
      for (const frame of built) Object.assign(frame, { [fromTable]: assembly })
      return built
    },
    pairedFrame: (...[kit, ...args]: Parameters<typeof actual.pairedFrame>) =>
      tableFrame(actual.pairedFrame(tableKit(kit), ...args)),
    tableBlock: (...args: Parameters<typeof actual.tableBlock>) => tableBuilt(actual.tableBlock(...args)),
    optionsBlock: (...args: Parameters<typeof actual.optionsBlock>) => tableBuilt(actual.optionsBlock(...args)),
  }
})

vi.mock("../blocks/prove/table/block.js", async (original) => {
  const actual = await original<typeof import("../blocks/prove/table/block.js")>()
  return { ...actual, table: tableBuilt(actual.table) }
})

const { blocksByNeed } = await import("../catalog/block-list.js")

const cellParts = new Set([
  "cell",
  "heat-cell",
  "value-label",
  "status-mark",
  "delta",
  "rating",
  "tick-box",
  "big-number",
])

function contentOf(node: TemplateNode): "head" | "label" | "value" | undefined {
  if (heading in node) return "head"
  if (partName in node && typeof node[partName] === "string") {
    if (node[partName] === "label") return "label"
    return cellParts.has(node[partName]) ? "value" : undefined
  }
  const layout = node.props?.layout
  if (typeof layout !== "object" || (layout.mode !== "row" && layout.mode !== "column")) return
  const content = node.children?.map(contentOf) ?? []
  return content.includes("head") ? "head" : content.includes("value") ? "value" : content.find(Boolean)
}

function gridOf(node: TemplateNode) {
  const layout = node.props?.layout
  if (typeof layout !== "object" || layout.mode !== "grid" || !("columns" in layout) || !Array.isArray(layout.columns))
    return
  const width = layout.columns.length
  if (width === 0) return
  const children = node.children?.filter((child) => child.props?.absolute !== true) ?? []
  const position = (child: TemplateNode) => {
    const cell = child.props?.cell
    return typeof cell === "object" && typeof cell.row === "number" && typeof cell.col === "number"
      ? { row: cell.row, col: cell.col, rows: Number(cell.rowSpan ?? 1), cols: Number(cell.colSpan ?? 1) }
      : undefined
  }
  const taken = new Set<number>()
  for (const child of children) {
    const cell = position(child)
    if (cell === undefined) continue
    for (let row = cell.row; row < cell.row + cell.rows; row += 1)
      for (let col = cell.col; col < cell.col + cell.cols; col += 1) taken.add(row * width + col)
  }
  let next = 0
  return children.map((child) => {
    const cell = position(child)
    const content = contentOf(child)
    if (cell !== undefined) return { row: cell.row, col: cell.col, content }
    while (taken.has(next)) next += 1
    const at = next++
    return { row: Math.floor(at / width), col: at % width, content }
  })
}

type Entry = NonNullable<ReturnType<typeof gridOf>>[number]

function hasHeader(entries: readonly Entry[], across: "row" | "col", trailing: boolean): boolean {
  const along = across === "row" ? "col" : "row"
  const populated = entries.filter(({ content }) => content !== undefined)
  const edges = populated.map((entry) => entry[across])
  return (trailing ? [Math.min(...edges), Math.max(...edges)] : [Math.min(...edges)]).some((edge) => {
    const edgeCells = populated.filter((entry) => entry[across] === edge)
    if (edgeCells.some(({ content }) => content === "value")) return false
    const explicit = edgeCells.some(({ content }) => content === "head")
    const tracks = new Set(edgeCells.map((entry) => entry[along]))
    const body = populated.filter((entry) => entry[across] !== edge && tracks.has(entry[along]))
    return (
      new Set(body.map((entry) => entry[along])).size >= 2 &&
      body.some(({ content }) => content === "value" || (explicit && content === "label"))
    )
  })
}

const isTable = (entries: readonly Entry[], trailing: boolean) =>
  hasHeader(entries, "row", trailing) || hasHeader(entries, "col", trailing)

function stripOf(node: TemplateNode, axis: "row" | "col"): readonly Entry[] | undefined {
  const layout = node.props?.layout
  if (
    typeof layout !== "object" ||
    layout.mode !== (axis === "row" ? "row" : "column") ||
    ("wrap" in layout && layout.wrap === true)
  )
    return
  return node.children
    ?.filter((child) => child.props?.absolute !== true)
    .map((child, at) => ({
      row: axis === "row" ? 0 : at,
      col: axis === "col" ? 0 : at,
      content: contentOf(child),
    }))
}

function stackedTableOutside(node: TemplateNode, axis: "row" | "col"): boolean {
  const runs: { node: TemplateNode; entries: readonly Entry[] }[][] = []
  let run = runs[0]
  let previous: string | undefined
  for (const child of node.children ?? []) {
    const grid = gridOf(child)
    const entries = grid ?? stripOf(child, axis)
    if (entries === undefined || entries.some((entry) => entry[axis] !== 0)) {
      previous = undefined
      continue
    }
    const cross = axis === "row" ? "col" : "row"
    const trackCount = Math.max(-1, ...entries.map((entry) => entry[cross])) + 1
    const shape = `${grid === undefined ? "strip" : "grid"}:${String(trackCount)}`
    if (run === undefined || shape !== previous) {
      run = []
      runs.push(run)
    }
    run.push({ node: child, entries })
    previous = shape
  }
  return runs.some(
    (strips) =>
      strips.length >= 2 &&
      strips.some(({ node }) => !(fromTable in node)) &&
      isTable(
        strips.flatMap(({ entries }, at) => entries.map((entry) => ({ ...entry, [axis]: at }))),
        false,
      ),
  )
}

function columnEdges(node: TemplateNode): string | undefined {
  const layout = node.props?.layout
  if (typeof layout !== "object") return
  const fills = (child: TemplateNode) => {
    const sizing = child.props?.sizing
    return typeof sizing === "object" && sizing.w === "fill"
  }
  const columns =
    layout.mode === "grid" && "columns" in layout
      ? layout.columns
      : layout.mode === "row" && !("wrap" in layout && layout.wrap === true) && node.children?.every(fills)
        ? node.children.map(() => ({ fr: 1 }))
        : undefined
  if (columns === undefined || !("gap" in layout)) return
  const padding = typeof layout.padding === "object" ? [layout.padding.l, layout.padding.r] : layout.padding
  return JSON.stringify([columns, layout.gap, padding])
}

function splitGridOutside(node: TemplateNode): boolean {
  const children = node.children ?? []
  return children.some((head, at) => {
    const body = children[at + 1]
    if (body === undefined) return false
    const assembly = fromTable in head ? head[fromTable] : undefined
    if (typeof assembly === "symbol" && fromTable in body && body[fromTable] === assembly) return false
    const entries = gridOf(body)
    const labels = gridOf(head) ?? stripOf(head, "row")
    if (labels === undefined || labels.some(({ row }) => row !== 0) || !entries?.some(({ row }) => row > 0))
      return false
    const edges = columnEdges(head)
    return (
      edges !== undefined &&
      edges === columnEdges(body) &&
      hasHeader([...labels, ...entries.map((entry) => ({ ...entry, row: entry.row + 1 }))], "row", false)
    )
  })
}

export function tableViolations(node: TemplateNode): readonly string[] {
  const part = partName in node ? node[partName] : undefined
  const children = node.children ?? []
  const grid = gridOf(node)
  const layout = node.props?.layout
  const axis =
    typeof layout === "object" && layout.mode === "column"
      ? "row"
      : typeof layout === "object" && layout.mode === "row" && !("wrap" in layout && layout.wrap === true)
        ? "col"
        : undefined
  const rule = !(fromTable in node) && (part === "header-row" || part === "row")
  const unownedGrid =
    !(fromTable in node) &&
    ((grid !== undefined && isTable(grid, true)) ||
      (axis !== undefined && stackedTableOutside(node, axis)) ||
      (axis === "row" && splitGridOutside(node)))
  return [
    ...(rule ? [`${part} (${node.name})`] : []),
    ...(unownedGrid ? [`grid (${node.name})`] : []),
    ...children.flatMap(tableViolations),
  ]
}

export function tableTestKit(block: Parameters<typeof kitFor>[0]): Kit {
  const base = kitFor(block)
  return {
    ...base,
    part: (name, props, place) => {
      const node = base.part(name, props, place)
      const isHeading = name === "header" || (name === "cell" && props?.role === "head")
      const identifiesRule = name !== "row" || props?.rule !== "none"
      return Object.assign(node, identifiesRule ? { [partName]: name } : {}, isHeading ? { [heading]: true } : {})
    },
  }
}

export function testTableRows(need: Need) {
  for (const block of blocksByNeed[need]) {
    const reason = nonTables.get(block.name)
    it.skipIf(reason !== undefined)(reason === undefined ? block.name : `${block.name}: ${reason}`, () => {
      const kit = tableTestKit(block)
      for (const form of block.forms) {
        const { frame } = block.build({}, kit, form)
        expect(tableViolations(frame), `${block.name} (${form}) must assemble these tables through table.ts`).toEqual(
          [],
        )
      }
    })
  }
}
