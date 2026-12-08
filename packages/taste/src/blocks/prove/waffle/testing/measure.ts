import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const cellsOf = (layers: readonly Layer[]) => itemsOf(layers, "Cell")

export const waffle = {
  "waf-gap-share": (layers: readonly Layer[]) => {
    const cells = cellsOf(layers)
    return cells.flatMap(({ parent, box }) => {
      const next = cells
        .filter((other) => other.parent === parent && other.box.y === box.y && other.box.x > box.x)
        .toSorted((a, b) => a.box.x - b.box.x)[0]
      return next === undefined ? [] : [(next.box.x - (box.x + box.w)) / box.w]
    })
  },
  "waf-cell-shape": (layers: readonly Layer[]) => cellsOf(layers).map(({ box }) => box.w / box.h),
}
