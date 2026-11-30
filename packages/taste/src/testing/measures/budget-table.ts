import type { Layer } from "../layers.js"

function headCells(layers: readonly Layer[]) {
  const root = layers.find(({ parent }) => parent === undefined)
  const header = layers.find(({ parent, name }) => root !== undefined && parent === root.id && name === "Header")
  return header === undefined
    ? []
    : layers.filter(({ parent }) => parent === header.id).map(({ name, box }) => ({ name, box }))
}

export const budgetTable = {
  "budget-table-label-share": (layers: readonly Layer[]) => {
    const [label, first, ...rest] = headCells(layers)
    if (label === undefined || first === undefined) return []
    const right = Math.max(first.box.x + first.box.w, ...rest.map(({ box }) => box.x + box.w))
    return [((first.box.x - label.box.x) / (right - label.box.x)) * 100]
  },
  "budget-table-periods": (layers: readonly Layer[]) => {
    const [, ...columns] = headCells(layers)
    return columns.length === 0 ? [] : [columns.filter(({ name }) => name !== "Total").length]
  },
}
