import { sameValue, type Props, type TreeNode } from "@airdesign/doom"

const isTextRow = (row: unknown): row is readonly string[] =>
  Array.isArray(row) && row.every((cell) => typeof cell === "string")

const isTextTable = (rows: unknown): rows is readonly (readonly string[])[] =>
  Array.isArray(rows) && rows.every(isTextRow)

function labelsStayInOrder(before: readonly string[], after: readonly string[]): boolean {
  const unchanged = (label: string) =>
    before.indexOf(label) === before.lastIndexOf(label) &&
    after.indexOf(label) === after.lastIndexOf(label) &&
    after.includes(label)
  return before.every((label, at) => !unchanged(label) || after[at] === label)
}

function renamedTable(origin: Props["origin"], next: TreeNode): boolean {
  const updated = typeof next.props === "function" ? undefined : next.props?.origin
  if (updated === undefined || origin.form !== updated.form) return false
  const { rows: oldTable, ...oldProps } = origin.props
  const { rows: newTable, ...newProps } = updated.props
  if (!isTextTable(oldTable) || !isTextTable(newTable) || !sameValue(oldProps, newProps)) return false
  const [oldHeader, ...oldRows] = oldTable
  const [newHeader, ...newRows] = newTable
  if (oldHeader === undefined || newHeader === undefined || oldHeader.length !== newHeader.length) return false
  const cells = (rows: readonly (readonly string[])[]) => rows.map((row) => row.slice(1))
  const labels = (rows: readonly (readonly string[])[]) => rows.map((row) => row[0] ?? "")
  const before = labels(oldRows)
  const after = labels(newRows)
  return (
    sameValue(cells(oldRows), cells(newRows)) &&
    (!sameValue(oldHeader, newHeader) || !sameValue(before, after)) &&
    labelsStayInOrder(oldHeader, newHeader) &&
    labelsStayInOrder(before, after)
  )
}

function keyedSlots(node: TreeNode, other: TreeNode, slot: string): TreeNode {
  const children = node.children ?? []
  const siblings = other.children ?? []
  const canPair = children.length === siblings.length
  return {
    ...node,
    ...(node.key === undefined && other.key === undefined && node.name !== other.name
      ? { key: `table slot${slot}` }
      : {}),
    children: children.map((child, at) => {
      const peer = canPair ? siblings[at] : undefined
      return peer?.type === child.type ? keyedSlots(child, peer, `${slot}/${String(at)}`) : child
    }),
  }
}

export function keepTableSlots(origin: Props["origin"], base: TreeNode, next: TreeNode) {
  return renamedTable(origin, next)
    ? { base: keyedSlots(base, next, ""), next: keyedSlots(next, base, "") }
    : { base, next }
}
