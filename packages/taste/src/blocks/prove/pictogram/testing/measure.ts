import type { Layer } from "../../../../testing/layers.js"
import { itemsOf, median, spanOf } from "../../../../testing/measures/marks.js"

export const pictogram = {
  "pictogram-geometry": (layers: readonly Layer[]) =>
    itemsOf(layers, "Array").flatMap(({ id }) => {
      const units = itemsOf(layers, "Unit").filter(({ parent }) => parent === id)
      const [first] = units
      if (first === undefined) return []
      const boxes = units.filter(({ box }) => box.y === first.box.y).map(({ box }) => box)
      const { from, to } = spanOf(boxes, "x", "w")
      return [(100 * median(boxes.map(({ w }) => w))) / (to - from)]
    }),
}
