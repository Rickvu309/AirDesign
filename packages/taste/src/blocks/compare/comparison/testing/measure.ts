import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const columns = (layers: readonly Layer[]) => itemsOf(layers, "Option").toSorted((a, b) => a.box.x - b.box.x)

export const comparison = {
  "comparison-column-balance": (layers: readonly Layer[]) => {
    const widths = columns(layers).map(({ box }) => box.w)
    return widths.length === 0 ? [] : [(Math.min(...widths) / Math.max(...widths)) * 100]
  },
  "comparison-gutter-share": (layers: readonly Layer[]) => {
    const found = columns(layers)
    const first = found[0]
    const last = found.at(-1)
    if (first === undefined || last === undefined) return []
    const union = last.box.x + last.box.w - first.box.x
    return found.slice(1).map((column, at) => {
      const before = found[at]!
      return ((column.box.x - (before.box.x + before.box.w)) / union) * 100
    })
  },
}
