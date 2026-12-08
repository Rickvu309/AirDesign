import type { Layer } from "../../../../testing/layers.js"
import { tableRows } from "../../../../testing/measures/table-header.js"

const shares = (layers: readonly Layer[]) => {
  const { header, cellsOf } = tableRows(layers)
  const cells = header === undefined ? [] : cellsOf(header)
  const left = Math.min(...cells.map(({ box }) => box.x))
  const right = Math.max(...cells.map(({ box }) => box.x + box.w))
  return cells.map(({ box }) => (box.w / (right - left)) * 100)
}

export const planTable = {
  "plan-action-width-share": (layers: readonly Layer[]) => shares(layers).slice(0, 1),
  "plan-meta-column-share": (layers: readonly Layer[]) => shares(layers).slice(1),
}
