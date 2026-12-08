import type { Layer } from "../../../../testing/layers.js"
import { itemsOf, median } from "../../../../testing/measures/marks.js"

const percent = 100

export const boxPlot = {
  "box-plot-geometry": (layers: readonly Layer[]) => {
    const boxes = itemsOf(layers, "Box")
    const centres = itemsOf(layers, "Name")
      .map(({ box }) => box.x + box.w / 2)
      .toSorted((a, b) => a - b)
    const pitches = centres.slice(1).map((centre, at) => centre - centres[at]!)
    return boxes.length === 0 || pitches.length === 0
      ? []
      : [(median(boxes.map(({ box }) => box.w)) / median(pitches)) * percent]
  },
}
