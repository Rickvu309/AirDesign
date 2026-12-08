import type { Layer } from "../../../../testing/layers.js"
import { itemsOf, median } from "../../../../testing/measures/marks.js"

export const headToHead = {
  "head-to-head-bar-share": (layers: readonly Layer[]) => {
    const rows = itemsOf(layers, "Bars").map(({ box }) => box.y)
    const pitches = rows.slice(1).map((top, at) => top - rows[at]!)
    return pitches.length === 0 ? [] : itemsOf(layers, "Bar").map(({ box }) => box.h / median(pitches))
  },
}
