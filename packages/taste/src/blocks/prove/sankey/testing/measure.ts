import type { Layer } from "../../../../testing/layers.js"
import { itemsOf, spanOf } from "../../../../testing/measures/marks.js"

export const sankey = {
  "sankey-geometry": (layers: readonly Layer[]) => {
    const exhibit = layers.find(({ name }) => name === "Exhibit")
    const marks = [...itemsOf(layers, "Node"), ...itemsOf(layers, "Flow")]
    if (exhibit === undefined || marks.length === 0) return []
    const { from, to } = spanOf(
      marks.map(({ box }) => box),
      "x",
      "w",
    )
    return [(100 * (to - from)) / exhibit.box.w]
  },
}
