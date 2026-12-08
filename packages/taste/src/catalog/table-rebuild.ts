import { sameValue, type Props, type TreeNode } from "@airdesign/doom"
import { keysOf } from "../block-props.js"
import { readTable } from "../families/tables/table.js"

type Rows = readonly (readonly string[])[]
type Pair = readonly [before: number, after: number]

const isTextRow = (row: unknown): row is readonly string[] =>
  Array.isArray(row) && row.every((cell) => typeof cell === "string")

const isTextTable = (rows: unknown): rows is Rows => Array.isArray(rows) && rows.every(isTextRow)

const tables = new Set([
  "table",
  "benchmark-table",
  "competitor-grid",
  "options-table",
  "plan-table",
  "budget-table",
  "feature-matrix",
  "scorecard",
  "owners-table",
  "weighted-scoring",
])

const unique = (labels: readonly string[], label: string) => labels.indexOf(label) === labels.lastIndexOf(label)

function pairsOf(before: readonly string[], after: readonly string[], evidence: (a: number, b: number) => number) {
  const pairs: Pair[] = []
  const old = new Set(before.keys())
  const next = new Set(after.keys())
  const match = (score: typeof evidence) => {
    const best = (options: ReadonlySet<number>, points: (at: number) => number) => {
      let winner: number | undefined
      let high = 0
      for (const at of options) {
        const value = points(at)
        if (value > high) {
          winner = at
          high = value
        } else if (value === high) winner = undefined
      }
      return winner
    }
    for (const a of old) {
      const b = best(next, (b) => score(a, b))
      if (b === undefined || best(old, (peer) => score(peer, b)) !== a) continue
      pairs.push([a, b])
      old.delete(a)
      next.delete(b)
    }
  }
  match((a, b) => Number(a === b && before[a] === after[b] && unique(before, before[a]!) && unique(after, after[b]!)))
  match((a, b) => Number(evidence(a, b) === Number.POSITIVE_INFINITY))
  match((a, b) => Number(before[a] === after[b] && unique(before, before[a]!) && unique(after, after[b]!)))
  match(evidence)
  if (sameValue(before, after)) match((a, b) => Number(a === b))
  return pairs
}

function evidenceOf(fields: readonly (readonly [string | undefined, string | undefined])[]): number {
  const compared = fields.filter(([a, b]) => (a ?? "") !== "" || (b ?? "") !== "")
  const equal = compared.filter(([a, b]) => a === b).length
  return equal === 0 ? 0 : equal === compared.length ? Number.POSITIVE_INFINITY : equal
}

function changedOptionItem(was: TreeNode, wanted: TreeNode): readonly [TreeNode, TreeNode] | undefined {
  const before = was.children ?? []
  const after = wanted.children ?? []
  if (before.length !== after.length) return undefined
  const removed = before.filter((item) => !after.some((next) => next.name === item.name))
  const added = after.filter((item) => !before.some((old) => old.name === item.name))
  return removed.length === 1 && added.length === 1 ? [removed[0]!, added[0]!] : undefined
}

function withNames(tree: TreeNode, names: ReadonlyMap<TreeNode, string>): TreeNode {
  const key = names.get(tree) ?? tree.key
  return {
    ...tree,
    ...(key === undefined ? {} : { key }),
    ...(tree.children === undefined ? {} : { children: tree.children.map((child) => withNames(child, names)) }),
  }
}

function tableOf(origin: Props["origin"], rows: Rows) {
  const block = origin.block
  const highlight = ["options-table", "competitor-grid", "feature-matrix", "weighted-scoring"].includes(block)
  const hasKey = ["competitor-grid", "feature-matrix", "scorecard", "owners-table"].includes(block)
  const reserved = ["Header"]
  if (hasKey) reserved.push("Key")
  if (block === "benchmark-table" && origin.props.title !== "") reserved.push("Title")
  if (block === "weighted-scoring") reserved.push("Scale", "Reason")
  const table = readTable(block, rows, [], highlight ? ["Highlight"] : [], reserved)
  if (block === "weighted-scoring") {
    const labels = table.body.map((row) => row[0] ?? "")
    const options = keysOf(labels, (at) => `Option ${String(at + 1)}`, reserved)
    return { ...table, rowNames: options.map((name) => `Option: ${name}`) }
  }
  if (block !== "budget-table") return table
  const groups: string[] = []
  const lines: string[] = []
  for (const [name = "", ...cells] of rows.slice(1)) (cells.length === 0 ? groups : lines).push(name)
  const groupKeys = keysOf(groups)
  const lineKeys = keysOf(lines)
  let group = 0
  let line = 0
  const rowNames = rows
    .slice(1)
    .map((row) => (row.length === 1 ? `Group: ${groupKeys[group++]!}` : `Line: ${lineKeys[line++]!}`))
  return { ...table, rowNames, names: ["Name", ...table.header.slice(1)] }
}

export function keepTableSlots(origin: Props["origin"], base: TreeNode, next: TreeNode) {
  const updated = typeof next.props === "function" ? undefined : next.props?.origin
  if (!tables.has(origin.block) || updated === undefined || origin.form !== updated.form) return { base, next }
  const oldRows = origin.props.rows
  const newRows = updated.props.rows
  if (!isTextTable(oldRows) || !isTextTable(newRows) || sameValue(oldRows, newRows)) return { base, next }
  const was = tableOf(origin, oldRows)
  const wanted = tableOf(updated, newRows)
  const stable = (a: readonly string[], b: readonly string[]) =>
    a.flatMap((label, i): Pair[] => {
      const j = b.indexOf(label)
      return j >= 0 && unique(a, label) && unique(b, label) ? [[i, j]] : []
    })
  const oldLabels = was.body.map((row) => row[0] ?? "")
  const newLabels = wanted.body.map((row) => row[0] ?? "")
  const sameRows = stable(oldLabels, newLabels)
  const columns = pairsOf(was.header.slice(1), wanted.header.slice(1), (a, b) =>
    evidenceOf(sameRows.map(([i, j]) => [was.body[i]?.[a + 1], wanted.body[j]?.[b + 1]])),
  ).map(([a, b]): Pair => [a + 1, b + 1])
  const rows = pairsOf(oldLabels, newLabels, (a, b) =>
    evidenceOf(columns.map(([i, j]) => [was.body[a]?.[i], wanted.body[b]?.[j]])),
  )
  const oldKeys = new Map<TreeNode, string>()
  const newKeys = new Map<TreeNode, string>()
  const key = (a: TreeNode, b: TreeNode, group: string) => {
    if (a.type !== b.type) return
    oldKeys.set(a, group)
    newKeys.set(b, group)
  }
  const drawnRows = (tree: TreeNode) =>
    origin.block === "weighted-scoring"
      ? tree.children?.find((child) => child.name === "Scores")?.children
      : tree.children
  const oldDrawn = drawnRows(base)
  const nextDrawn = drawnRows(next)
  const assign = (a: string, b: string, row: string) => {
    const old = oldDrawn?.find((child) => child.name === a)
    const nextRow = nextDrawn?.find((child) => child.name === b)
    if (old === undefined || nextRow === undefined) return
    key(old, nextRow, row)
    for (const [i, j] of [[0, 0] as const, ...columns]) {
      for (const tail of origin.block === "benchmark-table" ? ["", " value"] : [""]) {
        const cell = old.children?.find((child) => child.name === (was.names[i] ?? "") + tail)
        const peer = nextRow.children?.find((child) => child.name === (wanted.names[j] ?? "") + tail)
        if (cell === undefined || peer === undefined) continue
        const slot = `${row}/${String(i)}${tail}`
        key(cell, peer, slot)
        if (origin.block === "options-table" && a !== "Header" && i > 0) {
          const changed = changedOptionItem(cell, peer)
          if (changed !== undefined) key(...changed, `${slot}/item`)
        }
      }
    }
  }
  assign("Header", "Header", "table header")
  for (const [a, b] of rows) assign(was.rowNames[a]!, wanted.rowNames[b]!, `table row ${String(a)}`)
  return { base: withNames(base, oldKeys), next: withNames(next, newKeys) }
}
