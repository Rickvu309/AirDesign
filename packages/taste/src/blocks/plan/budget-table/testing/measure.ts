import type { Layer } from "../../../../testing/layers.js"
import { headerCells } from "../../../../testing/measures/marks.js"

export const budgetTable = {
  "budget-table-label-share": (layers: readonly Layer[]) => {
    const [label, first, ...rest] = headerCells(layers)
    if (label === undefined || first === undefined) return []
    const right = Math.max(first.box.x + first.box.w, ...rest.map(({ box }) => box.x + box.w))
    return [((first.box.x - label.box.x) / (right - label.box.x)) * 100]
  },
  "budget-table-periods": (layers: readonly Layer[]) => {
    const [, ...columns] = headerCells(layers)
    return columns.length === 0 ? [] : [columns.filter(({ name }) => name !== "Total").length]
  },
}
